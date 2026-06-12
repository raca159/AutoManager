import json
from typing import Literal
from unittest.mock import MagicMock

from langchain_core.messages import HumanMessage, SystemMessage
from langgraph.graph import StateGraph, START, END
from langgraph.types import interrupt, Command
from langgraph.checkpoint.postgres import PostgresSaver
from langgraph.prebuilt import ToolNode

from src.config import settings
from src.agent.state import AgentState
from src.agent.tools import AGENT_TOOLS

_llm = None


def get_llm():
    global _llm
    if _llm is None:
        if settings.openai_api_key:
            from langchain_openai import ChatOpenAI
            _llm = ChatOpenAI(model=settings.openai_model, api_key=settings.openai_api_key, temperature=0.2)
        else:
            mock = MagicMock()
            default_tasks = json.dumps({
                "tasks": [
                    {"subject": "Research and requirements analysis", "description": "Understand the scope document and identify key requirements", "estimated_days": 2, "dependencies": []},
                    {"subject": "Design solution approach", "description": "Outline technical approach based on requirements", "estimated_days": 3, "dependencies": [0]},
                    {"subject": "Implementation", "description": "Execute the planned work", "estimated_days": 5, "dependencies": [1]},
                    {"subject": "Testing and validation", "description": "Verify the implementation meets requirements", "estimated_days": 2, "dependencies": [2]},
                ]
            })
            mock.invoke.return_value = MagicMock(content=default_tasks)
            _llm = mock
    return _llm


tool_node = ToolNode(AGENT_TOOLS)

TASK_BREAKDOWN_PROMPT = """You are an engineering project planner. Given a scope document, break it down into discrete tasks.

Output a JSON object with:
- "tasks": array of {{ "subject": string, "description": string, "estimated_days": integer, "dependencies": list of integer indices }}

Rules:
- Minimum granularity is 1 day per task
- Each task should be a meaningful unit of work for one person
- Dependencies define task ordering (0-based indices into the list)
- Be realistic about time estimates
- Account for the knowledge context provided if available

Scope document:
{input_document}

Knowledge context (from similar past projects, if any):
{knowledge_context}

Web search results (if any):
{web_search_results}

Output ONLY the JSON object, no preamble."""


def _ingest_node(state: AgentState) -> AgentState:
    query = state["input_document"][:500]
    search_needed_prompt = f"Does this engineering scope require external research? Answer YES or NO only.\n\n{query}"
    decision = get_llm().invoke([HumanMessage(content=search_needed_prompt)])
    if hasattr(decision, 'content') and "YES" in str(decision.content).upper():
        try:
            search_results = [AGENT_TOOLS[0].invoke({"query": query})]
            return {**state, "web_search_results": search_results}
        except Exception:
            return state
    return state


def _break_down_node(state: AgentState) -> AgentState:
    prompt = TASK_BREAKDOWN_PROMPT.format(
        input_document=state["input_document"],
        knowledge_context=state.get("knowledge_context", "None"),
        web_search_results="\n".join(state.get("web_search_results", [])),
    )
    response = get_llm().invoke([SystemMessage(content=prompt)])
    content = str(response.content).strip()
    if "```json" in content:
        content = content.split("```json")[1].split("```")[0]
    elif "```" in content:
        content = content.split("```")[1].split("```")[0]
    data = json.loads(content)
    tasks = data.get("tasks", data if isinstance(data, list) else [])
    return {**state, "generated_tasks": tasks}


def _persist_node(state: AgentState) -> AgentState:
    return state


def _work_loop_node(state: AgentState) -> AgentState:
    return state


def _human_review_node(state: AgentState) -> AgentState:
    review_payload = {
        "session_id": state["session_id"],
        "tasks": state["generated_tasks"],
        "instructions": "Review the generated tasks. You can chat, modify, approve, or reject.",
    }
    sme_response = interrupt(review_payload)
    if isinstance(sme_response, dict):
        feedback = sme_response
    elif isinstance(sme_response, str):
        try:
            feedback = json.loads(sme_response)
        except json.JSONDecodeError:
            feedback = {"action": "chat", "message": sme_response}
    else:
        feedback = {"action": "chat", "message": str(sme_response)}
    chat_history = state.get("chat_history", [])
    if feedback.get("message"):
        chat_history.append({"role": "sme", "content": feedback["message"]})
    return {**state, "sme_feedback": feedback, "chat_history": chat_history}


def _chat_response_node(state: AgentState) -> AgentState:
    feedback = state.get("sme_feedback", {})
    sme_message = feedback.get("message", "")
    if not sme_message:
        return state
    tasks_json = json.dumps(state["generated_tasks"], indent=2)
    chat_history = state.get("chat_history", [])
    system_prompt = f"""You are an engineering project planning assistant.
You generated the following task breakdown:

{tasks_json}

The SME is now reviewing your work. Respond helpfully to their questions and suggestions.
If they ask you to modify a task, explain what changes you would make and update the task list.
Be concise and professional."""
    history_messages = []
    for msg in chat_history[-6:]:
        role = "user" if msg["role"] == "sme" else "assistant"
        history_messages.append(HumanMessage(content=msg["content"]) if role == "user" else SystemMessage(content=msg["content"]))
    messages = [SystemMessage(content=system_prompt)] + history_messages
    response_obj = get_llm().invoke(messages)
    chat_history.append({"role": "agent", "content": str(response_obj.content)})
    return {**state, "chat_history": chat_history, "sme_feedback": None}


def _finalize_node(state: AgentState) -> AgentState:
    return {**state, "final_decision": "approved"}


def _reject_node(state: AgentState) -> AgentState:
    return {**state, "final_decision": "rejected"}


def _route_after_review(state: AgentState) -> Literal["chat_response", "finalize", "reject", END]:
    feedback = state.get("sme_feedback", {})
    action = feedback.get("action", "chat")
    if action == "chat":
        return "chat_response"
    elif action in ("approve_all", "approve_task"):
        return "finalize"
    elif action in ("reject_all", "reject_task"):
        return "reject"
    return END


def _route_after_chat_response(state: AgentState) -> Literal["human_review"]:
    return "human_review"


def build_graph(checkpointer: PostgresSaver | None = None):
    builder = StateGraph(AgentState)
    builder.add_node("ingest", _ingest_node)
    builder.add_node("break_down", _break_down_node)
    builder.add_node("persist", _persist_node)
    builder.add_node("work_loop", _work_loop_node)
    builder.add_node("human_review", _human_review_node)
    builder.add_node("chat_response", _chat_response_node)
    builder.add_node("finalize", _finalize_node)
    builder.add_node("reject", _reject_node)

    builder.add_edge(START, "ingest")
    builder.add_edge("ingest", "break_down")
    builder.add_edge("break_down", "persist")
    builder.add_edge("persist", "work_loop")
    builder.add_edge("work_loop", "human_review")
    builder.add_conditional_edges("human_review", _route_after_review, {
        "chat_response": "chat_response",
        "finalize": "finalize",
        "reject": "reject",
        END: END,
    })
    builder.add_edge("chat_response", "human_review")
    builder.add_edge("finalize", END)
    builder.add_edge("reject", END)

    if checkpointer:
        return builder.compile(checkpointer=checkpointer)
    return builder.compile()

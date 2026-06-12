import json
from typing import Literal
from unittest.mock import MagicMock

from langchain_core.messages import HumanMessage, SystemMessage, AIMessage, ToolMessage
from langgraph.graph import StateGraph, START, END
from langgraph.types import interrupt, Command
from langgraph.checkpoint.postgres import PostgresSaver
from langgraph.prebuilt import ToolNode

from src.config import settings
from src.agent.state import AgentState
from src.agent.tools import AGENT_TOOLS, TASK_TOOLS

_llm = None


def get_llm(with_tools: bool = False):
    global _llm
    if _llm is None:
        if settings.openai_api_key:
            from langchain_openai import ChatOpenAI
            llm = ChatOpenAI(model=settings.openai_model, api_key=settings.openai_api_key, temperature=0.2)
            if with_tools:
                from langchain_core.tools import tool as langchain_tool
                @langchain_tool
                def get_tasks(query: str) -> str:
                    """Get all tasks for the current project. Query can be 'all' or empty."""
                    return json.dumps({"info": "Tool called. Results will be processed asynchronously."})
                @langchain_tool
                def update_task(task_id: int, subject: str = "", description: str = "") -> str:
                    """Update a task's subject and/or description."""
                    return json.dumps({"info": "Tool called. Update will be processed asynchronously."})
                @langchain_tool
                def add_task(subject: str, description: str, estimated_days: int) -> str:
                    """Add a new task to the project."""
                    return json.dumps({"info": "Tool called. Add will be processed asynchronously."})
                @langchain_tool
                def delete_task(task_id: int) -> str:
                    """Delete a task by id."""
                    return json.dumps({"info": "Tool called. Delete will be processed asynchronously."})
                llm = llm.bind_tools([get_tasks, update_task, add_task, delete_task])
            _llm = llm
        else:
            mock = MagicMock()
            default_content = json.dumps({
                "tasks": [
                    {"subject": "Research and requirements analysis", "description": "Understand the scope document and identify key requirements", "estimated_days": 2, "dependencies": []},
                    {"subject": "Design solution approach", "description": "Outline technical approach based on requirements", "estimated_days": 3, "dependencies": [0]},
                    {"subject": "Implementation", "description": "Execute the planned work", "estimated_days": 5, "dependencies": [1]},
                    {"subject": "Testing and validation", "description": "Verify the implementation meets requirements", "estimated_days": 2, "dependencies": [2]},
                ]
            })
            mock.invoke.return_value = MagicMock(content=default_content)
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


def _human_review_node(state: AgentState) -> AgentState:
    review_payload = {
        "project_id": state["project_id"],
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


async def _chat_response_node(state: AgentState) -> AgentState:
    feedback = state.get("sme_feedback", {})
    sme_message = feedback.get("message", "")
    if not sme_message:
        return state
    project_id = state["project_id"]
    tasks_json = json.dumps(state["generated_tasks"], indent=2)
    chat_history = state.get("chat_history", [])

    # Fetch current tasks from DB to give the LLM accurate context
    try:
        current_tasks = await TASK_TOOLS["get_tasks"](project_id)
        tasks_json = json.dumps(current_tasks, indent=2)
    except Exception:
        pass

    system_prompt = f"""You are an engineering project planning assistant working on project #{project_id}.

You have access to tools that let you view, create, update, and delete tasks in the database.
**When the SME asks you to modify a task, USE YOUR TOOLS to actually make the changes.**

Current task list:
{tasks_json}

The SME is reviewing your work. When they suggest changes:
1. Use your tools to make the changes directly
2. Confirm what you changed
3. If they ask for information, just respond conversationally

Be concise and professional."""

    llm = get_llm(with_tools=True)

    history_messages = []
    for msg in chat_history[-8:]:
        if msg["role"] == "sme":
            history_messages.append(HumanMessage(content=msg["content"]))
        elif msg["role"] == "agent":
            history_messages.append(AIMessage(content=msg["content"]))

    messages = [SystemMessage(content=system_prompt)] + history_messages

    response_obj = llm.invoke(messages)

    # Handle tool calls (real LLM only — mock doesn't produce them)
    if hasattr(response_obj, 'tool_calls') and response_obj.tool_calls:
        for tc in response_obj.tool_calls:
            fn_name = tc.get("name", "") if isinstance(tc, dict) else tc.name
            fn_args = tc.get("args", {}) if isinstance(tc, dict) else tc.args
            try:
                if fn_name == "get_tasks":
                    result = await TASK_TOOLS["get_tasks"](project_id)
                elif fn_name == "update_task":
                    result = await TASK_TOOLS["update_task"](
                        tc["args"]["task_id"] if isinstance(tc, dict) else tc.args["task_id"],
                        project_id=project_id,
                        subject=tc["args"].get("subject") if isinstance(tc, dict) else tc.args.get("subject"),
                        description=tc["args"].get("description") if isinstance(tc, dict) else tc.args.get("description"),
                        estimated_days=tc["args"].get("estimated_days") if isinstance(tc, dict) else tc.args.get("estimated_days"),
                    )
                elif fn_name == "add_task":
                    result = await TASK_TOOLS["add_task"](
                        project_id, fn_args.get("subject", ""), fn_args.get("description", ""), fn_args.get("estimated_days", 1)
                    )
                elif fn_name == "delete_task":
                    result = await TASK_TOOLS["delete_task"](
                        tc["args"]["task_id"] if isinstance(tc, dict) else tc.args["task_id"], project_id
                    )
                else:
                    result = {"error": f"Unknown tool: {fn_name}"}
                # Feed tool result back to LLM for final response
                messages.append(AIMessage(content=str(response_obj.content if hasattr(response_obj, 'content') else ""), tool_calls=(
                    [tc] if isinstance(tc, dict) else response_obj.tool_calls
                )))
                messages.append(ToolMessage(content=json.dumps(result), tool_call_id=(
                    tc.get("id", "") if isinstance(tc, dict) else tc.id
                )))
                response_obj = llm.invoke(messages)
            except Exception as e:
                chat_history.append({"role": "agent", "content": f"Error executing {fn_name}: {str(e)}"})
                return {**state, "chat_history": chat_history, "sme_feedback": None}

    final_text = str(response_obj.content) if hasattr(response_obj, 'content') else str(response_obj)
    chat_history.append({"role": "agent", "content": final_text})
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
    elif action == "approve_all":
        return "finalize"
    elif action == "reject_all":
        return "reject"
    return END


def _route_after_chat_response(state: AgentState) -> Literal["human_review"]:
    return "human_review"


def build_graph(checkpointer: PostgresSaver | None = None):
    builder = StateGraph(AgentState)
    builder.add_node("ingest", _ingest_node)
    builder.add_node("break_down", _break_down_node)
    builder.add_node("persist", _persist_node)
    builder.add_node("human_review", _human_review_node)
    builder.add_node("chat_response", _chat_response_node)
    builder.add_node("finalize", _finalize_node)
    builder.add_node("reject", _reject_node)

    builder.add_edge(START, "ingest")
    builder.add_edge("ingest", "break_down")
    builder.add_edge("break_down", "persist")
    builder.add_edge("persist", "human_review")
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

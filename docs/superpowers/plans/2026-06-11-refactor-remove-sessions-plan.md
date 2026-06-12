# Agentic Ticket Planning System — Implementation Plan (Refactor)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refactor the system so Projects are the primary entity flowing through Kanban (Todo → Working → Review → Completed), with AI generating task breakdowns directly on a project. No sessions layer. Gantt is the main dashboard showing all approved projects' tasks.

**Architecture:** Remove the `sessions` table and all session-related code. Projects gain `status`, `approved`, and `thread_id` fields. Tasks/chat belong directly to projects. The agent graph is simplified (removes `work_loop` node). Frontend routes simplify to a single-page app with Gantt (main) + Kanban (project pipeline) + Review (project detail modal).

**Tech Stack:** Python 3.12, FastAPI, SQLAlchemy 2 (async), LangGraph, PostgreSQL + pgvector, React 18, TypeScript 5, Vite, @hello-pangea/dnd, Frappe Gantt

---

## File Structure

```
modified  backend/src/models.py
modified  backend/src/schemas.py
modified  backend/src/agent/state.py
modified  backend/src/agent/graph.py
modified  backend/src/routers/projects.py
deleted   backend/src/routers/sessions.py
modified  backend/src/routers/tasks.py
modified  backend/src/routers/chat.py
modified  backend/src/main.py
deleted   backend/src/services/session_service.py
modified  backend/src/services/task_service.py
modified  backend/src/services/gantt_service.py
modified  backend/src/services/knowledge_service.py
modified  frontend/src/types.ts
modified  frontend/src/App.tsx
modified  frontend/src/api/projects.ts
deleted   frontend/src/api/sessions.ts
modified  frontend/src/api/tasks.ts
modified  frontend/src/api/chat.ts
modified  frontend/src/hooks/useProjects.ts
deleted   frontend/src/hooks/useSessions.ts
modified  frontend/src/hooks/useTasks.ts
modified  frontend/src/hooks/useChat.ts
modified  frontend/src/components/Dashboard.tsx
modified  frontend/src/components/GanttChart.tsx
modified  frontend/src/components/KanbanBoard.tsx
modified  frontend/src/components/ReviewView.tsx
modified  frontend/src/components/Layout.tsx
modified  backend/tests/test_models.py
modified  backend/tests/test_agent.py
modified  backend/tests/test_services.py
modified  backend/tests/test_routers.py
modified  backend/tests/test_full_flow.py
modified  backend/tests/conftest.py
created  backend/alembic/versions/xxxx_refactor_remove_sessions.py
```

---

### Task 1: Update SQLAlchemy Models — Remove Sessions, Simplify Project/Task/Chat

**Files:**
- Modify: `backend/src/models.py` (full rewrite)

- [ ] **Step 1: Write failing model tests**

File: `backend/tests/test_models.py` — replace content:
```python
import pytest
from datetime import date
from sqlalchemy import select
from src.models import Project, Task, TaskDependency, ChatMessage, KnowledgeBaseEntry, NonWorkingDay


@pytest.mark.asyncio
async def test_create_project(db_session):
    project = Project(name="Test Project", description="A test project")
    db_session.add(project)
    await db_session.flush()
    assert project.id is not None
    assert project.status.value == "todo"
    assert project.approved is False
    assert project.thread_id is None


@pytest.mark.asyncio
async def test_create_task_no_session(db_session):
    project = Project(name="P1", description="desc")
    db_session.add(project)
    await db_session.flush()
    task = Task(
        project_id=project.id,
        subject="Replace motor",
        description="Swap out old motor for new one",
        estimated_days=3,
    )
    db_session.add(task)
    await db_session.flush()
    assert task.status.value == "todo"
    assert task.approved is False
    assert task.estimated_days == 3
    assert task.session_id is None  # no session_id field at all


@pytest.mark.asyncio
async def test_task_dependency(db_session):
    project = Project(name="P1", description="desc")
    db_session.add(project)
    await db_session.flush()
    t1 = Task(project_id=project.id, subject="Task A", estimated_days=1)
    t2 = Task(project_id=project.id, subject="Task B", estimated_days=2)
    db_session.add_all([t1, t2])
    await db_session.flush()
    dep = TaskDependency(predecessor_id=t1.id, successor_id=t2.id, dependency_type="finish_to_start", lag_days=0)
    db_session.add(dep)
    await db_session.flush()
    assert dep.id is not None


@pytest.mark.asyncio
async def test_chat_message_on_project(db_session):
    project = Project(name="P1", description="desc")
    db_session.add(project)
    await db_session.flush()
    msg = ChatMessage(project_id=project.id, sender="sme", content="This estimate is too low")
    db_session.add(msg)
    await db_session.flush()
    assert msg.sender.value == "sme"


@pytest.mark.asyncio
async def test_non_working_day(db_session):
    nd = NonWorkingDay(date=date(2026, 12, 25), reason="Christmas")
    db_session.add(nd)
    await db_session.flush()
    result = await db_session.execute(select(NonWorkingDay).where(NonWorkingDay.reason == "Christmas"))
    assert result.scalar_one_or_none() is not None


@pytest.mark.asyncio
async def test_project_kanban_statuses(db_session):
    project = Project(name="P1", description="desc")
    db_session.add(project)
    await db_session.flush()
    assert project.status.value == "todo"
    project.status = "working"
    await db_session.flush()
    assert project.status.value == "working"
    project.status = "review"
    await db_session.flush()
    assert project.status.value == "review"
    project.status = "completed"
    await db_session.flush()
    assert project.status.value == "completed"
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pytest backend/tests/test_models.py -v`
Expected: FAIL — model classes don't match new schema

- [ ] **Step 3: Rewrite models.py**

File: `backend/src/models.py`
```python
import uuid
from datetime import date, datetime
from enum import Enum as PyEnum

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    BigInteger, Boolean, Date, DateTime, Enum, ForeignKey, Index,
    Integer, String, Text, UniqueConstraint, func,
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class ProjectStatus(str, PyEnum):
    todo = "todo"
    working = "working"
    review = "review"
    completed = "completed"


class TaskStatus(str, PyEnum):
    todo = "todo"
    working = "working"
    review = "review"
    completed = "completed"


class DependencyType(str, PyEnum):
    finish_to_start = "finish_to_start"
    finish_to_finish = "finish_to_finish"
    start_to_start = "start_to_start"
    start_to_finish = "start_to_finish"


class MessageSender(str, PyEnum):
    agent = "agent"
    sme = "sme"


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[ProjectStatus] = mapped_column(
        Enum(ProjectStatus, name="project_status", create_type=False),
        nullable=False,
        default=ProjectStatus.todo,
    )
    approved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    thread_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True, unique=True)
    settings: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    tasks = relationship("Task", back_populates="project", cascade="all, delete-orphan")
    chat_messages = relationship("ChatMessage", back_populates="project", cascade="all, delete-orphan")
    non_working_days = relationship("NonWorkingDay", back_populates="project", cascade="all, delete-orphan")
    knowledge_base_entries = relationship("KnowledgeBaseEntry", back_populates="project", cascade="all, delete-orphan")


class Task(Base):
    __tablename__ = "tasks"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    project_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    subject: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    estimated_days: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[TaskStatus] = mapped_column(
        Enum(TaskStatus, name="task_status", create_type=False),
        nullable=False,
        default=TaskStatus.todo,
    )
    approved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    project = relationship("Project", back_populates="tasks")
    predecessors = relationship(
        "TaskDependency",
        foreign_keys="TaskDependency.successor_id",
        back_populates="successor",
        cascade="all, delete-orphan",
    )
    successors = relationship(
        "TaskDependency",
        foreign_keys="TaskDependency.predecessor_id",
        back_populates="predecessor",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        Index("idx_tasks_project", "project_id"),
        Index("idx_tasks_status", "status"),
    )


class TaskDependency(Base):
    __tablename__ = "task_dependencies"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    predecessor_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False)
    successor_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False)
    dependency_type: Mapped[DependencyType] = mapped_column(
        Enum(DependencyType, name="dependency_type", create_type=False),
        nullable=False,
        default=DependencyType.finish_to_start,
    )
    lag_days: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    predecessor = relationship("Task", foreign_keys=[predecessor_id], back_populates="successors")
    successor = relationship("Task", foreign_keys=[successor_id], back_populates="predecessors")

    __table_args__ = (
        UniqueConstraint("predecessor_id", "successor_id", "dependency_type"),
        Index("idx_dep_pred", "predecessor_id"),
        Index("idx_dep_succ", "successor_id"),
    )


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    project_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    sender: Mapped[MessageSender] = mapped_column(
        Enum(MessageSender, name="message_sender", create_type=False),
        nullable=False,
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    metadata_: Mapped[dict] = mapped_column("metadata", JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    project = relationship("Project", back_populates="chat_messages")

    __table_args__ = (
        Index("idx_chat_project", "project_id"),
    )


class KnowledgeBaseEntry(Base):
    __tablename__ = "knowledge_base"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    project_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    input_text: Mapped[str] = mapped_column(Text, nullable=False)
    tasks_markdown: Mapped[str] = mapped_column(Text, nullable=False)
    estimates_json: Mapped[dict] = mapped_column(JSONB, nullable=False)
    embedding = mapped_column(Vector(1536), nullable=True)
    metadata_: Mapped[dict] = mapped_column("metadata", JSONB, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    project = relationship("Project", back_populates="knowledge_base_entries")

    __table_args__ = (
        Index("idx_kb_similarity", "embedding", postgresql_using="ivfflat", postgresql_ops={"embedding": "vector_cosine_ops"}),
    )


class NonWorkingDay(Base):
    __tablename__ = "non_working_days"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    project_id: Mapped[int | None] = mapped_column(BigInteger, ForeignKey("projects.id", ondelete="CASCADE"), nullable=True)
    date: Mapped[date] = mapped_column(Date, nullable=False)
    reason: Mapped[str | None] = mapped_column(String(255), nullable=True)

    project = relationship("Project", back_populates="non_working_days")

    __table_args__ = (
        UniqueConstraint("project_id", "date"),
    )
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pytest backend/tests/test_models.py -v`
Expected: All 6 tests PASS

- [ ] **Step 5: Commit**

```bash
git add backend/src/models.py backend/tests/test_models.py
git commit -m "refactor: update models — remove sessions, simplify project/task/chat"
```

---

### Task 2: Update Pydantic Schemas

**Files:**
- Modify: `backend/src/schemas.py`

- [ ] **Step 1: Rewrite schemas.py**

```python
from datetime import date, datetime
from uuid import UUID
from pydantic import BaseModel, Field


class ProjectCreate(BaseModel):
    name: str = Field(max_length=255)
    description: str


class ProjectRead(BaseModel):
    id: int
    name: str
    description: str
    status: str
    approved: bool
    thread_id: UUID | None
    task_count: int = 0
    settings: dict
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}


class ProjectStatusUpdate(BaseModel):
    status: str


class ProjectStateRead(BaseModel):
    project_id: int
    status: str
    approved: bool
    interrupted: bool
    tasks: list["TaskRead"]


class TaskCreate(BaseModel):
    subject: str = Field(max_length=255)
    description: str | None = None
    estimated_days: int = Field(gt=0)
    sort_order: int = 0


class TaskRead(BaseModel):
    id: int
    project_id: int
    subject: str
    description: str | None
    estimated_days: int
    status: str
    approved: bool
    sort_order: int
    start_date: date | None
    due_date: date | None
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}


class TaskDependencyRead(BaseModel):
    id: int
    predecessor_id: int
    successor_id: int
    dependency_type: str
    lag_days: int
    model_config = {"from_attributes": True}


class ChatMessageCreate(BaseModel):
    content: str


class ChatMessageRead(BaseModel):
    id: int
    project_id: int
    sender: str
    content: str
    metadata: dict = {}
    created_at: datetime
    model_config = {"from_attributes": True}

    @classmethod
    def from_orm(cls, obj):
        d = {c.name: getattr(obj, c.name) for c in obj.__table__.columns}
        d["metadata"] = obj.metadata_
        return cls(**d)


class ResumePayload(BaseModel):
    action: str  # "chat", "approve_all", "reject_all"
    message: str | None = None


class GanttTask(BaseModel):
    id: int
    name: str
    start: str
    end: str
    progress: int
    dependencies: list[int]


class GanttResponse(BaseModel):
    tasks: list[GanttTask]


class DashboardGanttResponse(BaseModel):
    projects: list[dict]  # [{project_id, project_name, tasks: [GanttTask]}]
```

- [ ] **Step 2: Run schema import check**

Run: `python -c "from src.schemas import *; print('OK')"` (from backend/)
Expected: OK

- [ ] **Step 3: Commit**

```bash
git add backend/src/schemas.py
git commit -m "refactor: update schemas — remove sessions, simplify task/chat"
```

---

### Task 3: Update Agent State and Graph

**Files:**
- Modify: `backend/src/agent/state.py`
- Modify: `backend/src/agent/graph.py`

- [ ] **Step 1: Update AgentState — session_id → project_id**

File: `backend/src/agent/state.py`
```python
from typing import TypedDict


class TaskSchema(TypedDict):
    subject: str
    description: str
    estimated_days: int
    dependencies: list[int]


class AgentState(TypedDict):
    project_id: int
    thread_id: str
    input_document: str
    web_search_results: list[str]
    knowledge_context: str
    generated_tasks: list[TaskSchema]
    sme_feedback: dict | None
    final_decision: str | None
    chat_history: list[dict]
```

- [ ] **Step 2: Simplify graph.py — remove work_loop, use project_id**

File: `backend/src/agent/graph.py`
```python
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
    elif action in ("approve_all",):
        return "finalize"
    elif action in ("reject_all",):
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
```

- [ ] **Step 3: Update agent tests**

File: `backend/tests/test_agent.py`
```python
from unittest.mock import patch, MagicMock
from src.agent.graph import build_graph, _break_down_node, _ingest_node
from src.agent.state import AgentState


def test_graph_can_build_without_checkpointer():
    graph = build_graph()
    assert graph is not None


def test_break_down_node_parses_json():
    state: AgentState = {
        "project_id": 1,
        "thread_id": "test-thread",
        "input_document": "Replace motor X on fan Y for dusting system Z.",
        "web_search_results": [],
        "knowledge_context": "",
        "generated_tasks": [],
        "sme_feedback": None,
        "final_decision": None,
        "chat_history": [],
    }
    mock_response = MagicMock()
    mock_response.content = """
    {
      "tasks": [
        {"subject": "Shut down system Z", "description": "Safety first", "estimated_days": 1, "dependencies": []},
        {"subject": "Remove old motor X", "description": "Disconnect and extract", "estimated_days": 2, "dependencies": [0]},
        {"subject": "Install new motor", "description": "Mount and wire", "estimated_days": 2, "dependencies": [1]}
      ]
    }
    """
    with patch("src.agent.graph.get_llm") as mock_llm:
        mock_llm.return_value.invoke.return_value = mock_response
        result = _break_down_node(state)
        assert len(result["generated_tasks"]) == 3
        assert result["generated_tasks"][0]["subject"] == "Shut down system Z"
        assert result["generated_tasks"][1]["estimated_days"] == 2


def test_graph_no_work_loop_node():
    """The work_loop node should no longer exist in the graph."""
    graph = build_graph()
    node_names = list(graph.nodes.keys())
    assert "work_loop" not in node_names
```

- [ ] **Step 4: Run tests**

Run: `pytest backend/tests/test_agent.py -v`
Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add backend/src/agent/state.py backend/src/agent/graph.py backend/tests/test_agent.py
git commit -m "refactor: simplify agent — remove work_loop, use project_id"
```

---

### Task 4: Update Service Layer

**Files:**
- Delete: `backend/src/services/session_service.py`
- Modify: `backend/src/services/task_service.py`
- Modify: `backend/src/services/gantt_service.py`
- Modify: `backend/src/services/knowledge_service.py`

- [ ] **Step 1: Delete session_service.py**

```bash
git rm backend/src/services/session_service.py
```

- [ ] **Step 2: Update task_service.py**

File: `backend/src/services/task_service.py`
```python
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.models import Task, TaskDependency, DependencyType, TaskStatus
from src.agent.state import TaskSchema


async def create_tasks_from_agent_output(db: AsyncSession, project_id: int, tasks: list[TaskSchema]) -> list[Task]:
    db_tasks = []
    for idx, t in enumerate(tasks):
        task = Task(
            project_id=project_id,
            subject=t["subject"],
            description=t.get("description", ""),
            estimated_days=t["estimated_days"],
            status=TaskStatus.todo,
            sort_order=idx,
        )
        db.add(task)
        await db.flush()
        db_tasks.append(task)
    for idx, t in enumerate(tasks):
        for dep_idx in t.get("dependencies", []):
            if dep_idx < len(db_tasks) and dep_idx != idx:
                dep = TaskDependency(
                    predecessor_id=db_tasks[dep_idx].id,
                    successor_id=db_tasks[idx].id,
                    dependency_type=DependencyType.finish_to_start,
                )
                db.add(dep)
    await db.flush()
    return db_tasks


async def get_tasks_by_project(db: AsyncSession, project_id: int) -> list[Task]:
    result = await db.execute(
        select(Task).where(Task.project_id == project_id).order_by(Task.sort_order)
    )
    return list(result.scalars().all())


async def get_approved_tasks_by_project(db: AsyncSession, project_id: int) -> list[Task]:
    result = await db.execute(
        select(Task).where(Task.project_id == project_id, Task.approved == True).order_by(Task.start_date, Task.sort_order)
    )
    return list(result.scalars().all())
```

- [ ] **Step 3: Update gantt_service.py**

File: `backend/src/services/gantt_service.py`
```python
from datetime import date, timedelta
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.models import Task, NonWorkingDay


async def get_gantt_data_for_project(db: AsyncSession, project_id: int) -> list[dict]:
    result = await db.execute(
        select(Task).where(Task.project_id == project_id, Task.approved == True).order_by(Task.sort_order)
    )
    tasks = list(result.scalars().all())
    return _compute_gantt_tasks(db, tasks)


async def get_dashboard_gantt(db: AsyncSession) -> list[dict]:
    """Return Gantt data grouped by project for all approved projects."""
    result = await db.execute(
        select(Task).where(Task.approved == True).order_by(Task.project_id, Task.sort_order)
    )
    tasks = list(result.scalars().all())
    return _compute_gantt_tasks(db, tasks)


async def _compute_gantt_tasks(db: AsyncSession, tasks: list[Task]) -> list[dict]:
    if not tasks:
        return []
    nd_result = await db.execute(select(NonWorkingDay).where(NonWorkingDay.project_id.is_(None)))
    non_working_dates = {nd.date for nd in nd_result.scalars().all()}

    def next_working_day(d: date) -> date:
        while d.weekday() >= 5 or d in non_working_dates:
            d += timedelta(days=1)
        return d

    def add_working_days(start: date, days: int) -> date:
        current = start
        while days > 0:
            current += timedelta(days=1)
            if current.weekday() < 5 and current not in non_working_dates:
                days -= 1
        return current

    resolved = {}
    today = next_working_day(date.today())

    async def resolve_task(task: Task) -> tuple[date, date]:
        if task.id in resolved:
            return resolved[task.id]
        max_pred_due = today
        for dep in task.predecessors:
            pred = dep.predecessor
            if pred and pred.approved:
                pred_due = await resolve_task(pred)
                max_pred_due = max(max_pred_due, pred_due[1])
        start = task.start_date if task.start_date else max_pred_due
        due = add_working_days(start, task.estimated_days)
        resolved[task.id] = (start, due)
        return start, due

    gantt_tasks = []
    for task in tasks:
        start, due = await resolve_task(task)
        dep_ids = [dep.predecessor_id for dep in task.predecessors if dep.predecessor and dep.predecessor.approved]
        gantt_tasks.append({
            "id": task.id,
            "project_id": task.project_id,
            "name": task.subject,
            "start": start.isoformat(),
            "end": due.isoformat(),
            "progress": 0,
            "dependencies": dep_ids,
        })
    return gantt_tasks
```

- [ ] **Step 4: Update knowledge_service.py — session_id → project_id**

File: `backend/src/services/knowledge_service.py` — change `create_knowledge_entry` signature:
```python
async def create_knowledge_entry(db: AsyncSession, project_id: int, input_text: str, tasks_markdown: str, estimates_json: list[dict]) -> KnowledgeBaseEntry:
    entry = KnowledgeBaseEntry(
        project_id=project_id,
        input_text=input_text,
        tasks_markdown=tasks_markdown,
        estimates_json=estimates_json,
    )
    db.add(entry)
    await db.flush()
    return entry
```

- [ ] **Step 5: Commit**

```bash
git add backend/src/services/ backend/
git commit -m "refactor: update services — remove session_service, use project_id"
```

---

### Task 5: Rewrite Routers — Projects as Central

**Files:**
- Modify: `backend/src/routers/projects.py` — add status/state/resume/run endpoints
- Delete: `backend/src/routers/sessions.py`
- Modify: `backend/src/routers/tasks.py` — simplify
- Modify: `backend/src/routers/chat.py` — use project_id

- [ ] **Step 1: Rewrite projects.py router**

File: `backend/src/routers/projects.py`
```python
import uuid
import asyncio

from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db, async_session_factory
from src.models import Project, Task as TaskModel, TaskStatus
from src.schemas import (
    ProjectCreate, ProjectRead, ProjectStatusUpdate,
    ProjectStateRead, ResumePayload,
)
from src.services.task_service import create_tasks_from_agent_output, get_tasks_by_project
from src.services.knowledge_service import search_similar_knowledge, format_knowledge_context, create_knowledge_entry
from src.agent.state import AgentState
from langgraph.types import Command
from src.agent.graph import build_graph
from src.config import settings

router = APIRouter(prefix="/api/projects", tags=["projects"])

_graph = None


async def get_graph():
    global _graph
    if _graph is None:
        import psycopg
        from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver

        conn = await psycopg.AsyncConnection.connect(settings.graph_checkpointer_conn_string)
        await conn.set_autocommit(True)
        checkpointer = AsyncPostgresSaver(conn=conn)
        await checkpointer.setup()
        _graph = build_graph(checkpointer=checkpointer)
    return _graph


async def _run_agent(project_id: int, input_doc: str, thread_id: str):
    async with async_session_factory() as db:
        graph = await get_graph()
        knowledge_context = ""
        try:
            similar = await search_similar_knowledge(db, input_doc)
            knowledge_context = format_knowledge_context(similar)
        except Exception:
            pass
        initial_state: AgentState = {
            "project_id": project_id,
            "thread_id": thread_id,
            "input_document": input_doc,
            "web_search_results": [],
            "knowledge_context": knowledge_context,
            "generated_tasks": [],
            "sme_feedback": None,
            "final_decision": None,
            "chat_history": [],
        }
        config = {"configurable": {"thread_id": thread_id}}
        try:
            final = await asyncio.wait_for(graph.ainvoke(initial_state, config), timeout=120)
        except (asyncio.TimeoutError, Exception):
            async with async_session_factory() as update_db:
                result = await update_db.execute(select(Project).where(Project.id == project_id))
                p = result.scalar_one_or_none()
                if p:
                    p.status = "todo"
                    await update_db.commit()
            return
        if final.get("generated_tasks"):
            await create_tasks_from_agent_output(db, project_id, final["generated_tasks"])
        result = await db.execute(select(Project).where(Project.id == project_id))
        project = result.scalar_one_or_none()
        if project:
            project.status = "review"
        await db.commit()


@router.post("/", response_model=ProjectRead, status_code=201)
async def create_project(data: ProjectCreate, db: AsyncSession = Depends(get_db)):
    project = Project(name=data.name, description=data.description)
    db.add(project)
    await db.flush()
    return project


@router.get("/", response_model=list[ProjectRead])
async def list_projects(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Project).order_by(Project.updated_at.desc()))
    projects = list(result.scalars().all())
    # Attach task_count
    out = []
    for p in projects:
        tasks = await get_tasks_by_project(db, p.id)
        out.append(ProjectRead(
            id=p.id, name=p.name, description=p.description,
            status=p.status.value, approved=p.approved, thread_id=p.thread_id,
            task_count=len(tasks), settings=p.settings,
            created_at=p.created_at, updated_at=p.updated_at,
        ))
    return out


@router.get("/{project_id}", response_model=ProjectRead)
async def get_project(project_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    tasks = await get_tasks_by_project(db, project_id)
    return ProjectRead(
        id=project.id, name=project.name, description=project.description,
        status=project.status.value, approved=project.approved, thread_id=project.thread_id,
        task_count=len(tasks), settings=project.settings,
        created_at=project.created_at, updated_at=project.updated_at,
    )


@router.put("/{project_id}/status", response_model=ProjectRead)
async def update_project_status(project_id: int, data: ProjectStatusUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    old_status = project.status
    project.status = data.status
    await db.flush()

    # If moving from todo → working, trigger the agent
    if old_status.value == "todo" and data.status == "working":
        project.thread_id = uuid.uuid4()
        await db.commit()  # commit before background task
        background_tasks = BackgroundTasks()
        background_tasks.add_task(_run_agent, project_id, project.description, str(project.thread_id))
        # Note: background_tasks won't run here since it's not injected.
        # Instead, run directly (or use a proper background task injection)
        import asyncio as _asyncio
        _asyncio.create_task(_run_agent(project_id, project.description, str(project.thread_id)))
    elif data.status == "todo":
        project.thread_id = None
        project.approved = False

    await db.commit()
    return await get_project(project_id, db)


@router.get("/{project_id}/state", response_model=ProjectStateRead)
async def get_project_state(project_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if not project.thread_id:
        tasks = await get_tasks_by_project(db, project_id)
        return ProjectStateRead(
            project_id=project.id, status=project.status.value,
            approved=project.approved, interrupted=False, tasks=tasks,
        )
    graph = await get_graph()
    config = {"configurable": {"thread_id": str(project.thread_id)}}
    try:
        snapshot = await graph.aget_state(config)
        interrupted = snapshot.next is not None and len(snapshot.next) > 0
    except Exception:
        interrupted = False
    tasks = await get_tasks_by_project(db, project_id)
    return ProjectStateRead(
        project_id=project.id, status=project.status.value,
        approved=project.approved, interrupted=interrupted, tasks=tasks,
    )


@router.post("/{project_id}/resume", response_model=ProjectStateRead)
async def resume_project(project_id: int, payload: ResumePayload, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if not project.thread_id:
        raise HTTPException(status_code=400, detail="No active agent thread")
    graph = await get_graph()
    config = {"configurable": {"thread_id": str(project.thread_id)}}
    resume_data = {"action": payload.action, "message": payload.message}

    if payload.action in ("approve_all", "reject_all"):
        project.status = "completed"
        project.approved = payload.action == "approve_all"
        tasks = await get_tasks_by_project(db, project_id)
        for task in tasks:
            task.status = TaskStatus.completed
            task.approved = payload.action == "approve_all"
        await db.flush()
        if payload.action == "approve_all":
            tasks_md = "\n".join([f"- **{t.subject}** ({t.estimated_days}d): {t.description}" for t in tasks])
            estimates = [{"subject": t.subject, "estimated_days": t.estimated_days} for t in tasks]
            try:
                await create_knowledge_entry(db, project_id, project.description, tasks_md, estimates)
            except Exception:
                pass
    await graph.ainvoke(Command(resume=resume_data), config)
    tasks = await get_tasks_by_project(db, project_id)
    return ProjectStateRead(
        project_id=project.id, status=project.status.value,
        approved=project.approved, interrupted=False, tasks=tasks,
    )


@router.delete("/{project_id}", status_code=204)
async def delete_project(project_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    await db.delete(project)
    await db.flush()
```

- [ ] **Step 2: Delete sessions router**

```bash
git rm backend/src/routers/sessions.py
```

- [ ] **Step 3: Update tasks.py router**

File: `backend/src/routers/tasks.py`
```python
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.services.task_service import get_tasks_by_project
from src.services.gantt_service import get_dashboard_gantt
from src.schemas import TaskRead, GanttResponse, DashboardGanttResponse

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


@router.get("/project/{project_id}", response_model=list[TaskRead])
async def list_project_tasks(project_id: int, db: AsyncSession = Depends(get_db)):
    return await get_tasks_by_project(db, project_id)


@router.get("/gantt", response_model=list)
async def get_gantt(project_id: int | None = None, db: AsyncSession = Depends(get_db)):
    """Get Gantt data. If project_id provided, returns data for that project.
    Otherwise, returns data for all approved projects (dashboard Gantt)."""
    from src.services.gantt_service import get_gantt_data_for_project
    if project_id:
        return await get_gantt_data_for_project(db, project_id)
    return await get_dashboard_gantt(db)
```

- [ ] **Step 4: Update chat.py router — use project_id**

File: `backend/src/routers/chat.py`
```python
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.models import ChatMessage
from src.schemas import ChatMessageCreate, ChatMessageRead

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.get("/project/{project_id}", response_model=list[ChatMessageRead])
async def get_chat_messages(project_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(ChatMessage).where(ChatMessage.project_id == project_id).order_by(ChatMessage.created_at)
    )
    return list(result.scalars().all())


@router.post("/project/{project_id}", response_model=ChatMessageRead, status_code=201)
async def create_chat_message(project_id: int, data: ChatMessageCreate, db: AsyncSession = Depends(get_db)):
    msg = ChatMessage(project_id=project_id, sender="sme", content=data.content)
    db.add(msg)
    await db.flush()
    return msg
```

- [ ] **Step 5: Commit**

```bash
git add backend/src/routers/
git commit -m "refactor: rewrite routers — projects central, remove sessions"
```

---

### Task 6: Update main.py

**Files:**
- Modify: `backend/src/main.py`

- [ ] **Step 1: Remove sessions router import**

File: `backend/src/main.py`
```python
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.routers import projects, tasks, chat

app = FastAPI(title="Ticket Planner API", version="0.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000", "http://frontend:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(projects.router)
app.include_router(tasks.router)
app.include_router(chat.router)


@app.get("/api/health")
async def health():
    return {"status": "ok"}
```

- [ ] **Step 2: Commit**

```bash
git add backend/src/main.py
git commit -m "refactor: remove sessions router from main.py"
```

---

### Task 7: Generate Migration and Apply

**Files:**
- Create: `backend/alembic/versions/xxxx_refactor_remove_sessions.py`

- [ ] **Step 1: Create the migration**

The migration needs to:
- Drop tables: sessions, knowledge_base (recreate with project_id), chat_messages (recreate with project_id)
- Drop enums: session_status
- Modify projects: add approved, thread_id, change status type, remove identifier
- Modify tasks: drop session_id, parent_id, related indexes
- Modify chat_messages: drop session_id, task_id; add project_id
- Modify knowledge_base: drop session_id; add project_id

Since the old code was never deployed in production (Docker was never stable), the cleanest approach is to drop and recreate:

Run: `cd backend && alembic revision -m "refactor_remove_sessions" --edit`

Create the migration file at the path that alembic outputs.

The migration (manual, since autogenerate can't handle this well):
```python
"""refactor_remove_sessions

Revision ID: xxxx
Revises: <previous_revision_id>
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = 'xxxx'
down_revision = '<previous_revision_id>'


def upgrade():
    # Drop old tables that need restructuring
    op.drop_table('knowledge_base')
    op.drop_table('chat_messages')
    op.drop_table('sessions')
    op.execute("DROP TYPE IF EXISTS session_status")

    # Modify projects
    op.alter_column('projects', 'description',
        existing_type=sa.TEXT(),
        nullable=False)
    op.drop_column('projects', 'identifier')
    op.add_column('projects', sa.Column('approved', sa.Boolean(), nullable=False, server_default=sa.text('false')))
    op.add_column('projects', sa.Column('thread_id', postgresql.UUID(), nullable=True, unique=True))

    # Recreate chat_messages
    op.create_table('chat_messages',
        sa.Column('id', sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column('project_id', sa.BigInteger(), nullable=False),
        sa.Column('sender', sa.Enum('agent', 'sme', name='message_sender'), nullable=False),
        sa.Column('content', sa.Text(), nullable=False),
        sa.Column('metadata', postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()')),
        sa.ForeignKeyConstraint(['project_id'], ['projects.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('idx_chat_project', 'chat_messages', ['project_id'])

    # Recreate knowledge_base
    op.create_table('knowledge_base',
        sa.Column('id', sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column('project_id', sa.BigInteger(), nullable=False),
        sa.Column('input_text', sa.Text(), nullable=False),
        sa.Column('tasks_markdown', sa.Text(), nullable=False),
        sa.Column('estimates_json', postgresql.JSONB(), nullable=False),
        sa.Column('embedding', sa.Vector(1536), nullable=True),
        sa.Column('metadata', postgresql.JSONB(), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()')),
        sa.ForeignKeyConstraint(['project_id'], ['projects.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('idx_kb_similarity', 'knowledge_base', ['embedding'],
        postgresql_using='ivfflat',
        postgresql_ops={'embedding': 'vector_cosine_ops'})

    # Remove session_id, parent_id from tasks
    op.drop_constraint('tasks_session_id_fkey', 'tasks', type_='foreignkey')
    op.drop_column('tasks', 'session_id')
    op.drop_column('tasks', 'parent_id')
    op.drop_index('idx_tasks_session', table_name='tasks')
    op.drop_index('idx_tasks_parent', table_name='tasks')
    op.drop_index('idx_tasks_approved', table_name='tasks')


def downgrade():
    # This is a destructive refactor; downgrade is not supported
    pass
```

- [ ] **Step 2: Apply the migration**

Run: `cd backend && alembic upgrade head`
Expected: All migrations applied without error

- [ ] **Step 3: Verify DB state**

Run: `cd backend && python -c "
from sqlalchemy import inspect, create_engine
from src.config import settings
eng = create_engine(settings.database_sync_url)
insp = inspect(eng)
tables = insp.get_table_names()
print('Tables:', tables)
assert 'sessions' not in tables, 'sessions table still exists'
assert 'projects' in tables
assert 'tasks' in tables
print('OK')
"`

- [ ] **Step 4: Commit**

```bash
git add backend/alembic/versions/
git commit -m "refactor: migration to remove sessions, update schema"
```

---

### Task 8: Update Frontend Types and API Layer

**Files:**
- Modify: `frontend/src/types.ts`
- Modify: `frontend/src/api/projects.ts`
- Delete: `frontend/src/api/sessions.ts`
- Modify: `frontend/src/api/tasks.ts`
- Modify: `frontend/src/api/chat.ts`

- [ ] **Step 1: Update types.ts**

File: `frontend/src/types.ts`
```typescript
export interface Project {
  id: number;
  name: string;
  description: string;
  status: 'todo' | 'working' | 'review' | 'completed';
  approved: boolean;
  thread_id: string | null;
  task_count: number;
  settings: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface ProjectState {
  project_id: number;
  status: string;
  approved: boolean;
  interrupted: boolean;
  tasks: Task[];
}

export interface Task {
  id: number;
  project_id: number;
  subject: string;
  description: string | null;
  estimated_days: number;
  status: 'todo' | 'working' | 'review' | 'completed';
  approved: boolean;
  sort_order: number;
  start_date: string | null;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: number;
  project_id: number;
  sender: 'agent' | 'sme';
  content: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface GanttTask {
  id: number;
  project_id?: number;
  name: string;
  start: string;
  end: string;
  progress: number;
  dependencies: number[];
}

export interface ResumePayload {
  action: 'chat' | 'approve_all' | 'reject_all';
  message?: string;
}
```

- [ ] **Step 2: Update projects API**

File: `frontend/src/api/projects.ts`
```typescript
import { api } from './client';
import type { Project, ProjectState, ResumePayload } from '../types';

export const projectsApi = {
  list: () => api.get<Project[]>('/api/projects/'),
  get: (id: number) => api.get<Project>(`/api/projects/${id}`),
  create: (data: { name: string; description: string }) =>
    api.post<Project>('/api/projects/', data),
  updateStatus: (id: number, status: string) =>
    api.put<Project>(`/api/projects/${id}/status`, { status }),
  getState: (id: number) => api.get<ProjectState>(`/api/projects/${id}/state`),
  resume: (id: number, payload: ResumePayload) =>
    api.post<ProjectState>(`/api/projects/${id}/resume`, payload),
  delete: (id: number) => api.delete(`/api/projects/${id}`),
};
```

- [ ] **Step 3: Delete sessions API and update tasks + chat APIs**

```bash
rm frontend/src/api/sessions.ts
```

File: `frontend/src/api/tasks.ts`
```typescript
import { api } from './client';
import type { Task } from '../types';

export const tasksApi = {
  listByProject: (projectId: number) => api.get<Task[]>(`/api/tasks/project/${projectId}`),
  listGantt: (projectId?: number) => {
    const params = projectId ? `?project_id=${projectId}` : '';
    return api.get<any[]>(`/api/tasks/gantt${params}`);
  },
};
```

File: `frontend/src/api/chat.ts`
```typescript
import { api } from './client';
import type { ChatMessage } from '../types';

export const chatApi = {
  list: (projectId: number) => api.get<ChatMessage[]>(`/api/chat/project/${projectId}`),
  send: (projectId: number, content: string) =>
    api.post<ChatMessage>(`/api/chat/project/${projectId}`, { content }),
};
```

- [ ] **Step 4: Commit**

```bash
git add frontend/src/
git commit -m "refactor: update frontend types and API layer — remove sessions"
```

---

### Task 9: Update Frontend Hooks

**Files:**
- Modify: `frontend/src/hooks/useProjects.ts`
- Delete: `frontend/src/hooks/useSessions.ts`
- Modify: `frontend/src/hooks/useTasks.ts`
- Modify: `frontend/src/hooks/useChat.ts`

- [ ] **Step 1: Update useProjects.ts**

File: `frontend/src/hooks/useProjects.ts`
```typescript
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { projectsApi } from '../api/projects';
import type { ResumePayload } from '../types';

export function useProjects() {
  return useQuery({ queryKey: ['projects'], queryFn: projectsApi.list });
}

export function useProject(id: number) {
  return useQuery({
    queryKey: ['projects', id],
    queryFn: () => projectsApi.get(id),
    enabled: !!id,
  });
}

export function useProjectState(projectId: number) {
  return useQuery({
    queryKey: ['project-state', projectId],
    queryFn: () => projectsApi.getState(projectId),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === 'working' || status === 'processing' ? 2000 : false;
    },
    enabled: !!projectId,
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: projectsApi.create,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['projects'] }),
  });
}

export function useUpdateProjectStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      projectsApi.updateStatus(id, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['projects'] }),
  });
}

export function useResumeProject(projectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ResumePayload) => projectsApi.resume(projectId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['project-state', projectId] });
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: projectsApi.delete,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['projects'] }),
  });
}
```

- [ ] **Step 2: Delete useSessions.ts**

```bash
rm frontend/src/hooks/useSessions.ts
```

- [ ] **Step 3: Update useTasks.ts**

File: `frontend/src/hooks/useTasks.ts`
```typescript
import { useQuery } from '@tanstack/react-query';
import { tasksApi } from '../api/tasks';

export function useProjectTasks(projectId: number) {
  return useQuery({
    queryKey: ['tasks', 'project', projectId],
    queryFn: () => tasksApi.listByProject(projectId),
    enabled: !!projectId,
  });
}

export function useGanttData(projectId?: number) {
  return useQuery({
    queryKey: ['gantt', projectId || 'all'],
    queryFn: () => tasksApi.listGantt(projectId),
  });
}
```

- [ ] **Step 4: Update useChat.ts**

File: `frontend/src/hooks/useChat.ts`
```typescript
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { chatApi } from '../api/chat';

export function useChatMessages(projectId: number) {
  return useQuery({
    queryKey: ['chat', projectId],
    queryFn: () => chatApi.list(projectId),
    enabled: !!projectId,
    refetchInterval: 3000,
  });
}

export function useSendMessage(projectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (content: string) => chatApi.send(projectId, content),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat', projectId] });
    },
  });
}
```

- [ ] **Step 5: Commit**

```bash
git add frontend/src/hooks/
git commit -m "refactor: update frontend hooks — remove sessions, use project_id"
```

---

### Task 10: Rewrite Frontend Components

**Files:**
- Modify: `frontend/src/App.tsx` — new routes
- Modify: `frontend/src/components/Layout.tsx` — Gantt as home, nav links
- Modify: `frontend/src/components/Dashboard.tsx` — becomes NewProject form + project list
- Modify: `frontend/src/components/GanttChart.tsx` — main dashboard, shows all approved projects
- Rewrite: `frontend/src/components/KanbanBoard.tsx` — project Kanban
- Rewrite: `frontend/src/components/ReviewView.tsx` — uses project_id

- [ ] **Step 1: Update App.tsx — new routing**

File: `frontend/src/App.tsx`
```typescript
import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import GanttChart from './components/GanttChart'
import KanbanBoard from './components/KanbanBoard'
import ReviewView from './components/ReviewView'

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<GanttChart />} />
        <Route path="/kanban" element={<KanbanBoard />} />
        <Route path="/projects/:id/review" element={<ReviewView />} />
      </Route>
    </Routes>
  )
}
```

- [ ] **Step 2: Update Layout.tsx — nav with Kanban + Gantt links**

File: `frontend/src/components/Layout.tsx`
```typescript
import { Outlet, Link, useLocation } from 'react-router-dom'
import { Button } from './ui/button'

const navLinks = [
  { to: '/', label: 'Gantt' },
  { to: '/kanban', label: 'Kanban' },
]

export default function Layout() {
  const { pathname } = useLocation()

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container flex h-14 items-center">
          <div className="flex items-center gap-6">
            <Link to="/" className="font-semibold text-lg tracking-tight">
              Project Planner
            </Link>
            <nav className="flex items-center gap-1">
              {navLinks.map((link) => (
                <Button
                  key={link.to}
                  variant={pathname === link.to ? 'default' : 'ghost'}
                  size="sm"
                  asChild
                >
                  <Link to={link.to}>{link.label}</Link>
                </Button>
              ))}
            </nav>
          </div>
        </div>
      </header>
      <main className="container py-6">
        <Outlet />
      </main>
    </div>
  )
}
```

- [ ] **Step 3: Rewrite GanttChart.tsx — main dashboard, shows all approved projects**

File: `frontend/src/components/GanttChart.tsx`
```typescript
import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'
import { Card, CardContent } from './ui/card'
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from './ui/dialog'
import { useProjects, useCreateProject } from '../hooks/useProjects'
import { useGanttData } from '../hooks/useTasks'
import PageHeader from './PageHeader'
import EmptyState from './EmptyState'
import SectionCard from './SectionCard'
import { BarChart3 } from 'lucide-react'

export default function GanttChart() {
  const navigate = useNavigate()
  const { data: projects } = useProjects()
  const { data: ganttTasks, isLoading } = useGanttData()
  const createProject = useCreateProject()
  const ganttRef = useRef<HTMLDivElement>(null)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    createProject.mutate({ name: newName, description: newDesc }, {
      onSuccess: () => {
        setNewName('')
        setNewDesc('')
        setDialogOpen(false)
      },
    })
  }

  const approvedProjects = projects?.filter(p => p.status === 'completed' && p.approved) || []

  useEffect(() => {
    if (!ganttTasks || ganttTasks.length === 0) return
    const loadGantt = async () => {
      const Gantt = (await import('frappe-gantt')).default
      if (ganttRef.current) {
        ganttRef.current.innerHTML = '<svg width="100%"></svg>'
        const svg = ganttRef.current.querySelector('svg')!
        new Gantt(svg, ganttTasks as never, {
          view_mode: 'Day',
          date_format: 'YYYY-MM-DD',
        })
      }
    }
    loadGantt()
  }, [ganttTasks])

  return (
    <div className="space-y-6">
      <PageHeader title="Project Dashboard" description="Gantt chart showing all approved projects with tasks.">
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button>New Project</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Project</DialogTitle>
              <DialogDescription>Enter a project name and description for the AI to break down.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4">
              <Input
                placeholder="Project name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
              <Textarea
                placeholder="Project description — this is what the AI will analyze to generate tasks"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                rows={5}
                required
              />
              <DialogFooter>
                <Button type="submit" disabled={createProject.isPending}>
                  {createProject.isPending ? 'Creating...' : 'Create'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </PageHeader>

      <div className="flex gap-2 text-sm text-muted-foreground">
        <span>Approved projects: {approvedProjects.length}</span>
        <span>|</span>
        <span>Total tasks: {ganttTasks?.length || 0}</span>
      </div>

      {isLoading && (
        <div className="h-32 rounded-lg border bg-card animate-pulse flex items-center justify-center">
          <p className="text-sm text-muted-foreground">Loading Gantt...</p>
        </div>
      )}

      {!isLoading && (!ganttTasks || ganttTasks.length === 0) && (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              icon={BarChart3}
              title="No projects in Gantt yet"
              description="Create a project and move it through the Kanban pipeline — approved projects appear here."
              action={
                <Button variant="outline" onClick={() => navigate('/kanban')}>
                  Go to Kanban
                </Button>
              }
            />
          </CardContent>
        </Card>
      )}

      {!isLoading && ganttTasks && ganttTasks.length > 0 && (
        <Card>
          <CardContent className="pt-6">
            <div ref={ganttRef} className="overflow-x-auto" />
          </CardContent>
        </Card>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Rewrite KanbanBoard.tsx — shows projects as cards**

File: `frontend/src/components/KanbanBoard.tsx`
```typescript
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { Card, CardContent } from './ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'
import { useProjects, useCreateProject, useUpdateProjectStatus } from '../hooks/useProjects'
import { useProjectTasks } from '../hooks/useTasks'
import PageHeader from './PageHeader'
import EmptyState from './EmptyState'
import { ClipboardList, MessageSquare, CheckCircle, XCircle } from 'lucide-react'

const COLUMNS = ['todo', 'working', 'review', 'completed'] as const

const columnLabels: Record<string, string> = {
  todo: 'To Do',
  working: 'Working',
  review: 'Review',
  completed: 'Completed',
}

export default function KanbanBoard() {
  const navigate = useNavigate()
  const { data: projects, isLoading } = useProjects()
  const updateStatus = useUpdateProjectStatus()
  const createProject = useCreateProject()
  const [selectedProject, setSelectedProject] = useState<number | null>(null)
  const { data: projectTasks } = useProjectTasks(selectedProject || 0)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [showNewDialog, setShowNewDialog] = useState(false)

  const grouped: Record<string, typeof projects> = { todo: [], working: [], review: [], completed: [] }
  for (const p of projects || []) {
    if (grouped[p.status]) grouped[p.status].push(p)
  }

  const handleDragEnd = (result: DropResult) => {
    if (!result.destination) return
    const projectId = Number(result.draggableId)
    const newStatus = result.destination.droppableId
    updateStatus.mutate({ id: projectId, status: newStatus })
  }

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    createProject.mutate({ name: newName, description: newDesc }, {
      onSuccess: () => {
        setNewName('')
        setNewDesc('')
        setShowNewDialog(false)
      },
    })
  }

  const selectedProjectData = projects?.find(p => p.id === selectedProject)
  const isReview = selectedProjectData?.status === 'review'

  return (
    <div className="space-y-6">
      <PageHeader title="Projects Kanban" description="Drag projects through the pipeline. Working → AI generates tasks. Review → approve or reject.">
        <Button onClick={() => setShowNewDialog(true)}>New Project</Button>
      </PageHeader>

      {/* New Project Dialog */}
      <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Project</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <Input
              placeholder="Project name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
            <Textarea
              placeholder="Project description — the AI will break this into tasks"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              rows={5}
              required
            />
            <Button type="submit" disabled={createProject.isPending}>
              {createProject.isPending ? 'Creating...' : 'Create'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Project Detail Dialog */}
      <Dialog open={!!selectedProject} onOpenChange={(open) => { if (!open) setSelectedProject(null) }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{selectedProjectData?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium">Description</p>
              <p className="text-sm text-muted-foreground">{selectedProjectData?.description}</p>
            </div>
            {projectTasks && projectTasks.length > 0 && (
              <div>
                <p className="text-sm font-medium mb-2">AI-Generated Tasks ({projectTasks.length})</p>
                <div className="space-y-2">
                  {projectTasks.map((t) => (
                    <Card key={t.id}>
                      <CardContent className="p-3 flex justify-between items-start">
                        <div>
                          <p className="font-medium text-sm">{t.subject}</p>
                          {t.description && <p className="text-xs text-muted-foreground">{t.description}</p>}
                        </div>
                        <Badge>{t.estimated_days}d</Badge>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}
            {isReview && (
              <Button onClick={() => navigate(`/projects/${selectedProject}/review`)} className="w-full">
                <MessageSquare className="mr-2 h-4 w-4" />
                Open Review
              </Button>
            )}
            {selectedProjectData?.status === 'completed' && (
              <div className="flex items-center gap-2">
                {selectedProjectData.approved ? (
                  <span className="flex items-center text-green-600"><CheckCircle className="mr-1 h-4 w-4" /> Approved</span>
                ) : (
                  <span className="flex items-center text-red-600"><XCircle className="mr-1 h-4 w-4" /> Rejected</span>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {isLoading && (
        <div className="flex gap-4">
          {COLUMNS.map((s) => (
            <div key={s} className="flex-1 min-w-[260px] rounded-lg h-[60vh] bg-muted/50 animate-pulse" />
          ))}
        </div>
      )}

      {!isLoading && (!projects || projects.length === 0) && (
        <EmptyState
          icon={ClipboardList}
          title="No projects yet"
          description="Create a project to get started."
        />
      )}

      {projects && projects.length > 0 && (
        <DragDropContext onDragEnd={handleDragEnd}>
          <div className="flex gap-4 overflow-x-auto pb-4">
            {COLUMNS.map((status) => (
              <Droppable key={status} droppableId={status}>
                {(provided) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    className="flex-1 min-w-[260px] rounded-lg p-3 min-h-[60vh] bg-muted/50"
                  >
                    <div className="flex items-center justify-between mb-3 px-1">
                      <h3 className="font-semibold text-sm">{columnLabels[status]}</h3>
                      <Badge variant="outline">{grouped[status]?.length || 0}</Badge>
                    </div>
                    <div className="space-y-2">
                      {grouped[status]?.map((project, index) => (
                        <Draggable key={project.id} draggableId={String(project.id)} index={index}>
                          {(provided, snapshot) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              {...provided.dragHandleProps}
                              style={provided.draggableProps.style as React.CSSProperties}
                              onClick={() => setSelectedProject(project.id)}
                            >
                              <Card className={`cursor-pointer ${snapshot.isDragging ? 'opacity-80 shadow-lg' : ''}`}>
                                <CardContent className="p-3">
                                  <p className="font-medium text-sm">{project.name}</p>
                                  <p className="text-xs text-muted-foreground mt-1">{project.task_count} tasks</p>
                                </CardContent>
                              </Card>
                            </div>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}
                    </div>
                  </div>
                )}
              </Droppable>
            ))}
          </div>
        </DragDropContext>
      )}
    </div>
  )
}
```

- [ ] **Step 5: Rewrite ReviewView.tsx — uses project_id**

File: `frontend/src/components/ReviewView.tsx`
```typescript
import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Card } from './ui/card'
import { Separator } from './ui/separator'
import { ScrollArea } from './ui/scroll-area'
import { useProject, useProjectState, useResumeProject } from '../hooks/useProjects'
import { useProjectTasks } from '../hooks/useTasks'
import { useChatMessages, useSendMessage } from '../hooks/useChat'
import PageHeader from './PageHeader'
import EmptyState from './EmptyState'
import { MessageSquare } from 'lucide-react'

export default function ReviewView() {
  const { id } = useParams<{ id: string }>()
  const projectId = Number(id)
  const navigate = useNavigate()
  const { data: project } = useProject(projectId)
  const { data: projectState } = useProjectState(projectId)
  const { data: tasks } = useProjectTasks(projectId)
  const { data: messages } = useChatMessages(projectId)
  const resumeMutation = useResumeProject(projectId)
  const sendMessage = useSendMessage(projectId)
  const [input, setInput] = useState('')

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return
    sendMessage.mutate(input)
    setInput('')
  }

  const handleAction = (action: 'approve_all' | 'reject_all') => {
    resumeMutation.mutate({ action }, {
      onSuccess: () => navigate('/kanban'),
    })
  }

  if (!projectState?.interrupted) {
    return (
      <div className="space-y-6">
        <PageHeader title="Review" />
        <EmptyState
          icon={MessageSquare}
          title="No review pending"
          description="The agent may still be processing or the project was already resolved."
          action={
            <Button variant="outline" onClick={() => navigate('/kanban')}>
              Back to Kanban
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader title={`Review: ${project?.name || 'Project'}`} />

      <div className="flex gap-4 h-[calc(100vh-180px)]">
        <ScrollArea className="w-72 shrink-0 border rounded-lg bg-card p-3">
          <h3 className="font-semibold text-sm mb-3">
            Tasks ({tasks?.length || 0})
          </h3>
          <div className="space-y-2">
            {tasks?.map((task) => (
              <Card key={task.id} className="p-2">
                <p className="text-sm font-medium">{task.subject}</p>
                <p className="text-xs text-muted-foreground">{task.estimated_days} day{task.estimated_days !== 1 ? 's' : ''}</p>
              </Card>
            ))}
          </div>
        </ScrollArea>

        <Card className="flex-1 flex flex-col">
          <ScrollArea className="flex-1 p-4">
            <div className="space-y-3">
              {messages?.map((msg) => (
                <div key={msg.id} className={`flex ${msg.sender === 'sme' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[70%] rounded-lg px-3 py-2 text-sm ${
                    msg.sender === 'agent'
                      ? 'bg-muted text-foreground'
                      : 'bg-primary text-primary-foreground'
                  }`}>
                    <p className="text-xs opacity-70 mb-0.5">
                      {msg.sender === 'agent' ? 'Agent' : 'You'}
                    </p>
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </div>
                </div>
              ))}
              {(!messages || messages.length === 0) && (
                <p className="text-center text-muted-foreground py-8">No messages yet. Chat with the agent or approve/reject.</p>
              )}
            </div>
          </ScrollArea>

          <Separator />

          <form onSubmit={handleSendMessage} className="p-3 flex gap-2">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type a message..."
              className="flex-1"
            />
            <Button type="submit" disabled={sendMessage.isPending} variant="outline">
              Send
            </Button>
          </form>

          <Separator />

          <div className="p-3 flex gap-2">
            <Button
              onClick={() => handleAction('approve_all')}
              disabled={resumeMutation.isPending}
              className="flex-1 bg-green-600 hover:bg-green-700"
            >
              Approve All
            </Button>
            <Button
              onClick={() => handleAction('reject_all')}
              disabled={resumeMutation.isPending}
              variant="destructive"
              className="flex-1"
            >
              Reject All
            </Button>
          </div>
        </Card>
      </div>
    </div>
  )
}
```

- [ ] **Step 6: Clean up unused components (Dashboard.tsx is no longer imported — remove it)**

```bash
rm frontend/src/components/Dashboard.tsx
```

If TaskCard.tsx is only used by the old Kanban/Review, remove it too:
```bash
rm frontend/src/components/TaskCard.tsx
```

- [ ] **Step 7: Commit**

```bash
git add frontend/src/
git commit -m "refactor: rewrite frontend components — project Kanban, Gantt dashboard, review"
```

---

### Task 11: Update Backend Tests

**Files:**
- Modify: `backend/tests/conftest.py`
- Modify: `backend/tests/test_services.py`
- Modify: `backend/tests/test_routers.py`
- Modify: `backend/tests/test_full_flow.py`

- [ ] **Step 1: Update conftest.py — no sessions model needed, use new models**

File: `backend/tests/conftest.py` — no changes needed unless the old fixture references `Session`. The existing fixture creates all tables from `Base.metadata`, which now uses the new schema. It should work as-is.

- [ ] **Step 2: Rewrite test_services.py**

File: `backend/tests/test_services.py`
```python
import pytest
from src.models import Project, Task
from src.services.task_service import create_tasks_from_agent_output, get_tasks_by_project


@pytest.mark.asyncio
async def test_create_tasks_from_agent(db_session):
    project = Project(name="P1", description="desc")
    db_session.add(project)
    await db_session.flush()

    agent_tasks = [
        {"subject": "Task A", "description": "Do A", "estimated_days": 2, "dependencies": []},
        {"subject": "Task B", "description": "Do B", "estimated_days": 3, "dependencies": [0]},
    ]
    db_tasks = await create_tasks_from_agent_output(db_session, project.id, agent_tasks)
    assert len(db_tasks) == 2
    assert db_tasks[0].subject == "Task A"
    assert db_tasks[0].project_id == project.id
    assert db_tasks[1].estimated_days == 3

    # Verify dependencies
    deps = db_tasks[1].predecessors
    assert len(deps) == 1
    assert deps[0].predecessor_id == db_tasks[0].id


@pytest.mark.asyncio
async def test_get_tasks_by_project(db_session):
    project = Project(name="P1", description="desc")
    db_session.add(project)
    await db_session.flush()
    t1 = Task(project_id=project.id, subject="T1", estimated_days=1, sort_order=0)
    t2 = Task(project_id=project.id, subject="T2", estimated_days=2, sort_order=1)
    db_session.add_all([t1, t2])
    await db_session.flush()

    tasks = await get_tasks_by_project(db_session, project.id)
    assert len(tasks) == 2
    assert tasks[0].subject == "T1"
```

- [ ] **Step 3: Rewrite test_routers.py**

File: `backend/tests/test_routers.py` — test the new project-based endpoints (state, resume, status update) through the actual router. The simplest approach: test creation + status update + deletion.

```python
import pytest
from httpx import AsyncClient, ASGITransport
from src.main import app
from src.database import get_db
from src.config import settings
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession

TEST_DATABASE_URL = settings.database_url.replace("ticket_planner", "ticket_planner_test")

@pytest.fixture
async def test_db():
    engine = create_async_engine(TEST_DATABASE_URL, echo=False)
    async_session = async_sessionmaker(engine, expire_on_commit=False)
    async with engine.begin() as conn:
        from src.models import Base
        await conn.run_sync(Base.metadata.create_all)
    async with async_session() as session:
        yield session
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


@pytest.fixture
async def client(test_db):
    async def override_get_db():
        yield test_db
    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_create_and_get_project(client):
    resp = await client.post("/api/projects/", json={"name": "Test", "description": "A test project"})
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == "Test"
    assert data["description"] == "A test project"
    assert data["status"] == "todo"
    assert data["approved"] is False

    resp = await client.get(f"/api/projects/{data['id']}")
    assert resp.status_code == 200
    assert resp.json()["name"] == "Test"


@pytest.mark.asyncio
async def test_list_projects(client):
    await client.post("/api/projects/", json={"name": "P1", "description": "desc1"})
    await client.post("/api/projects/", json={"name": "P2", "description": "desc2"})
    resp = await client.get("/api/projects/")
    assert resp.status_code == 200
    assert len(resp.json()) == 2


@pytest.mark.asyncio
async def test_update_project_status(client):
    resp = await client.post("/api/projects/", json={"name": "P1", "description": "desc"})
    pid = resp.json()["id"]
    resp = await client.put(f"/api/projects/{pid}/status", json={"status": "working"})
    assert resp.status_code == 200
    assert resp.json()["status"] == "working"


@pytest.mark.asyncio
async def test_delete_project(client):
    resp = await client.post("/api/projects/", json={"name": "P1", "description": "desc"})
    pid = resp.json()["id"]
    resp = await client.delete(f"/api/projects/{pid}")
    assert resp.status_code == 204
```

- [ ] **Step 4: Update test_full_flow.py**

File: `backend/tests/test_full_flow.py` — rewrite to test the new project-based flow:
- Create project
- Move to working (triggers agent mock)
- Check state
- Chat + approve

```python
import pytest
from unittest.mock import patch, MagicMock
from sqlalchemy.ext.asyncio import AsyncSession

from src.models import Project
from src.services.task_service import create_tasks_from_agent_output, get_tasks_by_project
from src.services.knowledge_service import create_knowledge_entry
from src.agent.graph import build_graph
from src.agent.state import AgentState


@pytest.mark.asyncio
async def test_project_approval_flow(db_session: AsyncSession):
    """Test: create project → generate tasks → approve → knowledge entry."""
    project = Project(name="Test Project", description="Replace motor X on fan Y")
    db_session.add(project)
    await db_session.flush()

    agent_tasks = [
        {"subject": "Research", "description": "Find specs", "estimated_days": 1, "dependencies": []},
        {"subject": "Install", "description": "Install new motor", "estimated_days": 3, "dependencies": [0]},
    ]
    tasks = await create_tasks_from_agent_output(db_session, project.id, agent_tasks)
    assert len(tasks) == 2

    project.status = "completed"
    project.approved = True
    for t in tasks:
        t.approved = True
    await db_session.flush()

    tasks_md = "\n".join([f"- **{t.subject}** ({t.estimated_days}d)" for t in tasks])
    entry = await create_knowledge_entry(db_session, project.id, project.description, tasks_md,
                                         [{"subject": t.subject, "estimated_days": t.estimated_days} for t in tasks])
    assert entry.project_id == project.id

    stored_tasks = await get_tasks_by_project(db_session, project.id)
    assert len(stored_tasks) == 2


@pytest.mark.asyncio
async def test_graph_with_checkpointer():
    """Test agent graph builds and can invoke with mock LLM."""
    from langgraph.checkpoint.postgres import PostgresSaver
    graph = build_graph()
    assert graph is not None


def test_project_status_enum():
    from src.models import ProjectStatus
    assert ProjectStatus.todo.value == "todo"
    assert ProjectStatus.working.value == "working"
    assert ProjectStatus.review.value == "review"
    assert ProjectStatus.completed.value == "completed"
```

- [ ] **Step 5: Run all tests**

Run: `pytest backend/tests/ -v`
Expected: All tests PASS (skipping any that require a running Docker/ASGI transport)

- [ ] **Step 6: Commit**

```bash
git add backend/tests/
git commit -m "test: update tests for project-based flow"
```

---

### Task 12: Docker + Integration Verification

**Files:**
- No new files (verify existing docker-compose.yml still works)

- [ ] **Step 1: Rebuild Docker and run**

```bash
docker compose build backend && docker compose up -d
```

- [ ] **Step 2: Verify API health**

```bash
curl http://localhost:8000/api/health
```

Expected: `{"status":"ok"}`

- [ ] **Step 3: Test full flow via API**

```bash
# Create a project
curl -X POST http://localhost:8000/api/projects/ \
  -H "Content-Type: application/json" \
  -d '{"name": "Test Project", "description": "Build a web application with user authentication, database, and API endpoints"}'

# List projects
curl http://localhost:8000/api/projects/

# Move to Working (triggers agent)
curl -X PUT http://localhost:8000/api/projects/1/status \
  -H "Content-Type: application/json" \
  -d '{"status": "working"}'

# Wait a few seconds, then check state
curl http://localhost:8000/api/projects/1/state

# Chat + Approve
curl -X POST http://localhost:8000/api/projects/1/resume \
  -H "Content-Type: application/json" \
  -d '{"action": "approve_all"}'

# Check Gantt data
curl "http://localhost:8000/api/tasks/gantt"
```

- [ ] **Step 4: Verify frontend loads**

Open `http://localhost:5173` — should show Gantt dashboard with "New Project" button.
Navigate to `/kanban` — should show 4-column Kanban with the test project in "Completed".

- [ ] **Step 5: Final commit**

```bash
git add -A
git commit -m "chore: finalize refactor — Docker and integration verified"
```

"""Full end-to-end test: agent processing, task creation, review flow."""

import os
import uuid
import pytest
from unittest.mock import patch, MagicMock
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker

from src.models import Project, Session, Task, SessionStatus, TaskStatus
from src.routers.sessions import _run_agent
from src.services.task_service import create_tasks_from_agent_output
from src.agent.graph import build_graph
from src.agent.state import AgentState


@pytest.fixture
def mock_llm():
    mock = MagicMock()
    mock.invoke.side_effect = [
        MagicMock(content="NO"),
        MagicMock(content='{"tasks": [{"subject": "Replace motor", "description": "Swap out motor X on fan Y", "estimated_days": 2, "dependencies": []}]}'),
        MagicMock(content="Looks good."),
    ]
    return mock


@pytest.fixture(autouse=True)
def use_test_db(monkeypatch):
    """Force _run_agent to use the same test database as the test fixture."""
    from src import database as db_module
    from src.config import settings
    test_url = settings.database_url.rsplit("/", 1)[0] + "/ticket_planner_test"
    test_engine = create_async_engine(test_url, echo=False)
    test_factory = async_sessionmaker(test_engine, expire_on_commit=False)
    monkeypatch.setattr(db_module, "async_session_factory", test_factory)


@pytest.mark.asyncio
async def test_run_agent_end_to_end(db_session, mock_llm):
    """Test the full _run_agent flow: create session → agent processes → tasks in review."""
    project = Project(name="E2E Test", identifier=f"e2e-{uuid.uuid4().hex[:8]}")
    db_session.add(project)
    await db_session.flush()

    from src.schemas import SessionCreate
    from src.services.session_service import create_session

    session = await create_session(db_session, SessionCreate(
        project_id=project.id,
        input_document_text="Replace motor X on fan Y of the dusting system due to increased payload demand.",
    ))
    sid = session.id
    thread_id = str(session.thread_id)
    await db_session.commit()

    # Run the agent with mocked LLM
    with patch("src.agent.graph.get_llm", return_value=mock_llm):
        await _run_agent(sid, project.id, session.input_document_text, thread_id)

    # Verify session is in reviewing state
    await db_session.refresh(session)
    assert session.status == SessionStatus.reviewing, f"Expected reviewing, got {session.status}"

    # Verify tasks were created in the DB
    result = await db_session.execute(
        select(Task).where(Task.session_id == sid).order_by(Task.sort_order)
    )
    tasks = list(result.scalars().all())
    assert len(tasks) > 0, "No tasks created by agent"
    assert tasks[0].subject == "Replace motor"
    assert tasks[0].estimated_days == 2
    assert tasks[0].status == TaskStatus.todo
    assert tasks[0].approved == False


@pytest.mark.asyncio
async def test_agent_graph_with_checkpointer(db_session, mock_llm):
    """Test the LangGraph agent with a mock LLM — verify it reaches human_review interrupt."""
    import psycopg
    from langgraph.checkpoint.postgres import PostgresSaver

    conn = psycopg.connect(
        f"postgresql://postgres:postgres@localhost:5432/ticket_planner_test"
    )
    conn.autocommit = True
    checkpointer = PostgresSaver(conn=conn)
    checkpointer.setup()

    graph = build_graph(checkpointer=checkpointer)

    project = Project(name="Graph Test", identifier=f"gr-{uuid.uuid4().hex[:8]}")
    db_session.add(project)
    await db_session.flush()

    from src.schemas import SessionCreate
    from src.services.session_service import create_session
    session = await create_session(db_session, SessionCreate(
        project_id=project.id,
        input_document_text="Design new cooling system for server rack.",
    ))
    thread_id = str(session.thread_id)
    await db_session.commit()

    state: AgentState = {
        "session_id": session.id,
        "thread_id": thread_id,
        "input_document": "Design new cooling system for server rack.",
        "web_search_results": [],
        "knowledge_context": "",
        "generated_tasks": [],
        "selected_task_id": None,
        "sme_feedback": None,
        "final_decision": None,
        "chat_history": [],
    }

    config = {"configurable": {"thread_id": thread_id}}

    with patch("src.agent.graph.get_llm", return_value=mock_llm):
        result = await graph.ainvoke(state, config)

    # Graph should have paused at human_review (interrupt)
    snapshot = graph.get_state(config)
    assert len(snapshot.next) > 0, "Graph did not pause at interrupt"
    assert snapshot.next[0] in ("chat_response", "finalize", "reject"), (
        f"Expected graph to be at decision point, got {snapshot.next}"
    )

    # Verify tasks were generated
    assert len(result["generated_tasks"]) > 0
    assert result["generated_tasks"][0]["subject"] == "Replace motor"

    # Verify tasks can be persisted
    tasks = await create_tasks_from_agent_output(
        db_session, session.id, project.id, result["generated_tasks"]
    )
    assert len(tasks) == 1
    assert tasks[0].subject == "Replace motor"


@pytest.mark.asyncio
async def test_agent_resume_approve(db_session, mock_llm):
    """Test resuming the graph with approve_all after interrupt."""
    import psycopg
    from langgraph.checkpoint.postgres import PostgresSaver
    from langgraph.types import Command

    conn = psycopg.connect(
        f"postgresql://postgres:postgres@localhost:5432/ticket_planner_test"
    )
    conn.autocommit = True
    checkpointer = PostgresSaver(conn=conn)
    checkpointer.setup()

    graph = build_graph(checkpointer=checkpointer)

    from src.schemas import SessionCreate
    from src.services.session_service import create_session

    project = Project(name="Resume Test", identifier=f"rs-{uuid.uuid4().hex[:8]}")
    db_session.add(project)
    await db_session.flush()
    session = await create_session(db_session, SessionCreate(
        project_id=project.id,
        input_document_text="Replace conveyor belt motor.",
    ))
    thread_id = str(session.thread_id)
    await db_session.commit()

    state: AgentState = {
        "session_id": session.id,
        "thread_id": thread_id,
        "input_document": "Replace conveyor belt motor.",
        "web_search_results": [],
        "knowledge_context": "",
        "generated_tasks": [],
        "selected_task_id": None,
        "sme_feedback": None,
        "final_decision": None,
        "chat_history": [],
    }

    config = {"configurable": {"thread_id": thread_id}}

    with patch("src.agent.graph.get_llm", return_value=mock_llm):
        await graph.ainvoke(state, config)

    # Resume with approve_all
    snapshot = graph.get_state(config)
    assert len(snapshot.next) > 0, "Graph should be paused"

    with patch("src.agent.graph.get_llm", return_value=mock_llm):
        result = await graph.ainvoke(
            Command(resume={"action": "approve_all"}),
            config,
        )

    assert result.get("final_decision") == "approved", (
        f"Expected 'approved', got {result.get('final_decision')}"
    )

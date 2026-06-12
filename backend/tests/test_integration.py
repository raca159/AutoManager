"""Integration tests for critical backend paths with mocked LLM."""

import uuid
import pytest
from unittest.mock import patch, MagicMock
from httpx import AsyncClient, ASGITransport
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from src.main import app
from src.services.task_service import create_tasks_from_agent_output
from src.models import Project, Session, Task


@pytest.fixture
def mock_llm():
    mock = MagicMock()
    mock.invoke.side_effect = [
        MagicMock(content="NO"),
        MagicMock(content='{"tasks": [{"subject": "Replace motor", "description": "Swap out motor X", "estimated_days": 2, "dependencies": []}]}'),
        MagicMock(content="This plan looks good."),
    ]
    return mock


@pytest.mark.asyncio
async def test_api_health():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        resp = await client.get("/api/health")
        assert resp.status_code == 200
        assert resp.json() == {"status": "ok"}


@pytest.mark.asyncio
async def test_project_crud():
    transport = ASGITransport(app=app)
    identifier = f"crud-{uuid.uuid4().hex[:8]}"
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        create = await client.post("/api/projects/", json={
            "name": "CRUD Test", "identifier": identifier,
        })
        assert create.status_code == 201
        pid = create.json()["id"]

        get = await client.get(f"/api/projects/{pid}")
        assert get.status_code == 200
        assert get.json()["name"] == "CRUD Test"

        listing = await client.get("/api/projects/")
        assert any(p["id"] == pid for p in listing.json())


@pytest.mark.skip(reason="ASGITransport + asyncpg event loop conflict")
@pytest.mark.asyncio
async def test_full_api_flow_without_db_session():
    """Test project → session → chat → gantt flow via API only (no db_session fixture)."""
    transport = ASGITransport(app=app)
    identifier = f"flow-{uuid.uuid4().hex[:8]}"

    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Create project via API
        proj = await client.post("/api/projects/", json={
            "name": "Flow Test", "identifier": identifier,
        })
        assert proj.status_code == 201
        pid = proj.json()["id"]

        # Create session via API
        sess = await client.post("/api/sessions/", json={
            "project_id": pid,
            "input_document_text": "Scope document for testing.",
        })
        assert sess.status_code == 201
        sid = sess.json()["id"]

        # Get session state
        state = await client.get(f"/api/sessions/{sid}/state")
        assert state.status_code == 200
        assert state.json()["session_id"] == sid

        # Send chat message
        msg = await client.post(f"/api/chat/session/{sid}", json={
            "content": "Hello, please review.",
        })
        assert msg.status_code == 201
        assert msg.json()["sender"] == "sme"

        # List chat messages
        msgs = await client.get(f"/api/chat/session/{sid}")
        assert msgs.status_code == 200
        assert len(msgs.json()) == 1

        # Gantt endpoint (empty since no approved tasks)
        gantt = await client.get(f"/api/tasks/project/{pid}/gantt")
        assert gantt.status_code == 200


@pytest.mark.asyncio
async def test_task_service(db_session):
    """Test task service directly (no API, just services + DB)."""
    project = Project(name="Test", identifier=f"t-{uuid.uuid4().hex[:8]}")
    db_session.add(project)
    await db_session.flush()

    s = Session(project_id=project.id, input_document_text="test", thread_id=uuid.uuid4())
    db_session.add(s)
    await db_session.flush()

    agent_tasks = [
        {"subject": "Task 1", "description": "First", "estimated_days": 2, "dependencies": []},
        {"subject": "Task 2", "description": "Second", "estimated_days": 3, "dependencies": [0]},
    ]
    tasks = await create_tasks_from_agent_output(db_session, s.id, project.id, agent_tasks)
    assert len(tasks) == 2

    result = await db_session.execute(
        select(Task)
        .where(Task.session_id == s.id)
        .order_by(Task.sort_order)
        .options(selectinload(Task.predecessors))
    )
    all_tasks = list(result.scalars().all())
    assert len(all_tasks[1].predecessors) == 1
    assert all_tasks[1].predecessors[0].predecessor_id == all_tasks[0].id


@pytest.mark.asyncio
async def test_agent_breakdown_with_mock(mock_llm):
    """Test the full agent pipeline with mocked LLM (no external calls, no DB)."""
    from src.agent.graph import build_graph
    from src.agent.state import AgentState

    graph = build_graph()

    state: AgentState = {
        "session_id": 1,
        "thread_id": "test-thread",
        "input_document": "Replace motor X on fan Y for dusting system Z.",
        "web_search_results": [],
        "knowledge_context": "",
        "generated_tasks": [],
        "selected_task_id": None,
        "sme_feedback": None,
        "final_decision": None,
        "chat_history": [],
    }

    with patch("src.agent.graph.get_llm", return_value=mock_llm):
        result = await graph.ainvoke(state)

    assert "generated_tasks" in result
    assert len(result["generated_tasks"]) == 1
    assert result["generated_tasks"][0]["subject"] == "Replace motor"
    assert result["generated_tasks"][0]["estimated_days"] == 2

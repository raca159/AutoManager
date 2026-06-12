import pytest
import uuid
from sqlalchemy import select

from src.models import Project, Session, Task
from src.services.session_service import create_session, get_session, get_sessions_by_project
from src.services.task_service import create_tasks_from_agent_output


@pytest.mark.asyncio
async def test_create_and_get_session(db_session):
    project = Project(name="Test", identifier="test")
    db_session.add(project)
    await db_session.flush()
    from src.schemas import SessionCreate
    data = SessionCreate(project_id=project.id, input_document_text="Test doc")
    session = await create_session(db_session, data)
    assert session.id is not None
    assert session.thread_id is not None
    fetched = await get_session(db_session, session.id)
    assert fetched is not None
    assert fetched.input_document_text == "Test doc"
    sessions = await get_sessions_by_project(db_session, project.id)
    assert len(sessions) == 1


@pytest.mark.asyncio
async def test_create_tasks_from_agent_output(db_session):
    project = Project(name="Test", identifier="test")
    db_session.add(project)
    await db_session.flush()
    session = Session(project_id=project.id, input_document_text="Test", thread_id=uuid.uuid4())
    db_session.add(session)
    await db_session.flush()
    agent_tasks = [
        {"subject": "Task 1", "description": "First thing", "estimated_days": 2, "dependencies": []},
        {"subject": "Task 2", "description": "After Task 1", "estimated_days": 3, "dependencies": [0]},
    ]
    tasks = await create_tasks_from_agent_output(db_session, session.id, project.id, agent_tasks)
    assert len(tasks) == 2
    result = await db_session.execute(
        select(Task).where(Task.session_id == session.id).order_by(Task.sort_order)
    )
    all_tasks = list(result.scalars().all())
    task2 = all_tasks[1]
    await db_session.refresh(task2, ["predecessors"])
    assert len(task2.predecessors) == 1
    assert task2.predecessors[0].predecessor_id == all_tasks[0].id

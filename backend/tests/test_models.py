import pytest
import uuid
from datetime import date
from sqlalchemy import select

from src.models import (
    Project, ProjectStatus,
    Session, SessionStatus,
    Task, TaskStatus,
    TaskDependency, DependencyType,
    ChatMessage, MessageSender,
    KnowledgeBaseEntry,
    NonWorkingDay,
)


@pytest.mark.asyncio
async def test_create_project(db_session):
    project = Project(name="Test Project", identifier="test-proj", description="A test")
    db_session.add(project)
    await db_session.flush()
    assert project.id is not None
    assert project.status == ProjectStatus.active


@pytest.mark.asyncio
async def test_create_session_with_thread(db_session):
    project = Project(name="P1", identifier="p1")
    db_session.add(project)
    await db_session.flush()

    thread_id = uuid.uuid4()
    session = Session(
        project_id=project.id,
        input_document_text="Replace motor X for fan Y",
        thread_id=thread_id,
    )
    db_session.add(session)
    await db_session.flush()

    assert session.thread_id == thread_id
    assert session.status == SessionStatus.pending


@pytest.mark.asyncio
async def test_create_task(db_session):
    project = Project(name="P1", identifier="p1")
    db_session.add(project)
    await db_session.flush()

    thread_id = uuid.uuid4()
    session = Session(project_id=project.id, input_document_text="test", thread_id=thread_id)
    db_session.add(session)
    await db_session.flush()

    task = Task(
        session_id=session.id,
        project_id=project.id,
        subject="Replace motor",
        description="Swap out old motor for new one",
        estimated_days=3,
    )
    db_session.add(task)
    await db_session.flush()

    assert task.status == TaskStatus.todo
    assert task.approved is False
    assert task.estimated_days == 3


@pytest.mark.asyncio
async def test_task_dependency(db_session):
    project = Project(name="P1", identifier="p1")
    db_session.add(project)
    await db_session.flush()
    s = Session(project_id=project.id, input_document_text="test", thread_id=uuid.uuid4())
    db_session.add(s)
    await db_session.flush()
    t1 = Task(session_id=s.id, project_id=project.id, subject="Task A", estimated_days=1)
    t2 = Task(session_id=s.id, project_id=project.id, subject="Task B", estimated_days=2)
    db_session.add_all([t1, t2])
    await db_session.flush()

    dep = TaskDependency(predecessor_id=t1.id, successor_id=t2.id, dependency_type="finish_to_start", lag_days=0)
    db_session.add(dep)
    await db_session.flush()

    assert dep.id is not None
    assert dep.dependency_type == DependencyType.finish_to_start


@pytest.mark.asyncio
async def test_chat_message(db_session):
    project = Project(name="P1", identifier="p1")
    db_session.add(project)
    await db_session.flush()
    s = Session(project_id=project.id, input_document_text="test", thread_id=uuid.uuid4())
    db_session.add(s)
    await db_session.flush()

    msg = ChatMessage(session_id=s.id, sender="sme", content="This estimate is too low")
    db_session.add(msg)
    await db_session.flush()

    assert msg.sender == MessageSender.sme
    assert msg.task_id is None


@pytest.mark.asyncio
async def test_non_working_day(db_session):
    nd = NonWorkingDay(date=date(2026, 12, 25), reason="Christmas")
    db_session.add(nd)
    await db_session.flush()

    result = await db_session.execute(select(NonWorkingDay).where(NonWorkingDay.reason == "Christmas"))
    assert result.scalar_one_or_none() is not None


@pytest.mark.asyncio
async def test_task_relationships(db_session):
    """Test hierarchy and dependency relationships between tasks."""
    project = Project(name="P1", identifier="p1")
    db_session.add(project)
    await db_session.flush()
    s = Session(project_id=project.id, input_document_text="test", thread_id=uuid.uuid4())
    db_session.add(s)
    await db_session.flush()

    parent = Task(session_id=s.id, project_id=project.id, subject="Parent", estimated_days=5)
    db_session.add(parent)
    await db_session.flush()

    child = Task(session_id=s.id, project_id=project.id, subject="Child", estimated_days=2, parent_id=parent.id)
    db_session.add(child)
    await db_session.flush()

    assert child.parent_id == parent.id
    await db_session.refresh(parent, ["children"])
    assert child in parent.children

    # Test dependency
    dep = TaskDependency(predecessor_id=parent.id, successor_id=child.id, dependency_type="finish_to_start", lag_days=1)
    db_session.add(dep)
    await db_session.flush()

    await db_session.refresh(parent, ["successors"])
    await db_session.refresh(child, ["predecessors"])
    assert dep in parent.successors
    assert dep in child.predecessors


@pytest.mark.asyncio
async def test_knowledge_base_entry(db_session):
    """Test KnowledgeBaseEntry with pgvector (nullable embedding for tests)."""
    project = Project(name="P1", identifier="p1")
    db_session.add(project)
    await db_session.flush()
    s = Session(project_id=project.id, input_document_text="test", thread_id=uuid.uuid4())
    db_session.add(s)
    await db_session.flush()

    entry = KnowledgeBaseEntry(
        session_id=s.id,
        input_text="Replace motor X",
        tasks_markdown="- Task 1 (2d)",
        estimates_json=[{"subject": "Task 1", "estimated_days": 2}],
    )
    db_session.add(entry)
    await db_session.flush()

    assert entry.id is not None
    assert entry.embedding is None


@pytest.mark.asyncio
async def test_database_connection(db_session):
    from sqlalchemy import text
    result = await db_session.execute(text("SELECT 1"))
    assert result.scalar() == 1


def test_project_create_schema():
    from src.schemas import ProjectCreate
    p = ProjectCreate(name="Test", identifier="test")
    assert p.name == "Test"


def test_project_read_from_attributes():
    from src.schemas import ProjectRead
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc)
    p = ProjectRead.model_validate({
        "id": 1, "name": "T", "description": None, "identifier": "t",
        "status": "active", "settings": {}, "created_at": now, "updated_at": now,
    })
    assert p.id == 1
    assert p.name == "T"

import pytest
from datetime import date
from sqlalchemy import select
from src.models import Project, ProjectStatus, Task, TaskDependency, ChatMessage, MessageSender, KnowledgeBaseEntry, NonWorkingDay


@pytest.mark.asyncio
async def test_create_project(db_session):
    project = Project(name="Test Project", description="A test project")
    db_session.add(project)
    await db_session.flush()
    assert project.id is not None
    assert project.status == ProjectStatus.todo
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
    assert msg.sender == MessageSender.sme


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
    assert project.status == ProjectStatus.todo
    project.status = ProjectStatus.working
    await db_session.flush()
    assert project.status == ProjectStatus.working
    project.status = ProjectStatus.review
    await db_session.flush()
    assert project.status == ProjectStatus.review
    project.status = ProjectStatus.completed
    await db_session.flush()
    assert project.status == ProjectStatus.completed

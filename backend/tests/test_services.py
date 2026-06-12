import pytest
from sqlalchemy import select

from src.models import Project, Task, TaskDependency, KnowledgeBaseEntry
from src.services.task_service import create_tasks_from_agent_output, get_tasks_by_project, get_approved_tasks_by_project
from src.services.gantt_service import get_gantt_data_for_project
from src.services.knowledge_service import create_knowledge_entry


@pytest.mark.asyncio
async def test_create_tasks_from_agent_output(db_session):
    project = Project(name="Test", description="Test project")
    db_session.add(project)
    await db_session.flush()
    agent_tasks = [
        {"subject": "Task 1", "description": "First thing", "estimated_days": 2, "dependencies": []},
        {"subject": "Task 2", "description": "After Task 1", "estimated_days": 3, "dependencies": [0]},
    ]
    tasks = await create_tasks_from_agent_output(db_session, project.id, agent_tasks)
    assert len(tasks) == 2
    result = await db_session.execute(
        select(Task).where(Task.project_id == project.id).order_by(Task.sort_order)
    )
    all_tasks = list(result.scalars().all())
    task2 = all_tasks[1]
    await db_session.refresh(task2, ["predecessors"])
    assert len(task2.predecessors) == 1
    assert task2.predecessors[0].predecessor_id == all_tasks[0].id


@pytest.mark.asyncio
async def test_get_tasks_by_project_returns_all(db_session):
    project = Project(name="Test", description="Test project")
    db_session.add(project)
    await db_session.flush()
    t1 = Task(project_id=project.id, subject="A", estimated_days=1, sort_order=0, approved=False)
    t2 = Task(project_id=project.id, subject="B", estimated_days=2, sort_order=1, approved=True)
    db_session.add_all([t1, t2])
    await db_session.flush()
    tasks = await get_tasks_by_project(db_session, project.id)
    assert len(tasks) == 2


@pytest.mark.asyncio
async def test_get_approved_tasks_by_project(db_session):
    project = Project(name="Test", description="Test project")
    db_session.add(project)
    await db_session.flush()
    t1 = Task(project_id=project.id, subject="A", estimated_days=1, sort_order=0, approved=False)
    t2 = Task(project_id=project.id, subject="B", estimated_days=2, sort_order=1, approved=True)
    db_session.add_all([t1, t2])
    await db_session.flush()
    tasks = await get_approved_tasks_by_project(db_session, project.id)
    assert len(tasks) == 1
    assert tasks[0].subject == "B"


@pytest.mark.asyncio
async def test_get_gantt_data_for_project(db_session):
    project = Project(name="Test", description="Test project")
    db_session.add(project)
    await db_session.flush()
    t1 = Task(project_id=project.id, subject="Task 1", estimated_days=3, sort_order=0, approved=True)
    t2 = Task(project_id=project.id, subject="Task 2", estimated_days=2, sort_order=1, approved=True)
    db_session.add_all([t1, t2])
    await db_session.flush()
    dep = TaskDependency(predecessor_id=t1.id, successor_id=t2.id)
    db_session.add(dep)
    await db_session.flush()
    await db_session.refresh(t2, ["predecessors"])
    result = await get_gantt_data_for_project(db_session, project.id)
    assert len(result) == 2
    names = {r["name"] for r in result}
    assert names == {"Task 1", "Task 2"}
    for r in result:
        assert "project_id" in r
        assert r["project_id"] == project.id
        assert "start" in r
        assert "end" in r


@pytest.mark.asyncio
async def test_create_knowledge_entry(db_session):
    project = Project(name="Test", description="Test project")
    db_session.add(project)
    await db_session.flush()
    entry = await create_knowledge_entry(
        db_session, project.id, "input text", "tasks md", [{"task": "test"}]
    )
    assert entry.id is not None
    assert entry.project_id == project.id
    assert entry.input_text == "input text"
    assert entry.tasks_markdown == "tasks md"
    assert entry.estimates_json == [{"task": "test"}]

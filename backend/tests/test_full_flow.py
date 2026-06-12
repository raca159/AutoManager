import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from src.models import Project
from src.services.task_service import create_tasks_from_agent_output, get_tasks_by_project
from src.services.knowledge_service import create_knowledge_entry
from src.agent.graph import build_graph


@pytest.mark.asyncio
async def test_project_approval_flow(db_session: AsyncSession):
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


def test_project_status_enum():
    from src.models import ProjectStatus
    assert ProjectStatus.todo.value == "todo"
    assert ProjectStatus.working.value == "working"
    assert ProjectStatus.review.value == "review"
    assert ProjectStatus.completed.value == "completed"


def test_graph_can_build():
    graph = build_graph()
    assert graph is not None

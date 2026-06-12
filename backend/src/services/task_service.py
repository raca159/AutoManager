from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.models import Task, TaskDependency, DependencyType, TaskStatus
from src.agent.state import TaskSchema


async def create_tasks_from_agent_output(db: AsyncSession, session_id: int, project_id: int, tasks: list[TaskSchema]) -> list[Task]:
    db_tasks = []
    for idx, t in enumerate(tasks):
        task = Task(
            session_id=session_id,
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


async def get_tasks_by_session(db: AsyncSession, session_id: int) -> list[Task]:
    result = await db.execute(
        select(Task).where(Task.session_id == session_id).order_by(Task.sort_order)
    )
    return list(result.scalars().all())


async def get_tasks_by_project(db: AsyncSession, project_id: int) -> list[Task]:
    result = await db.execute(
        select(Task).where(Task.project_id == project_id, Task.approved == True).order_by(Task.start_date, Task.sort_order)
    )
    return list(result.scalars().all())

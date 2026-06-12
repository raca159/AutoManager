import json

from langchain_community.tools.tavily_search import TavilySearchResults
from langchain_core.tools import tool

from src.config import settings
from src.database import async_session_factory
from src.models import Task, TaskDependency, DependencyType, TaskStatus


@tool
def web_search(query: str) -> str:
    """Search the web for technical specifications, engineering standards,
    equipment specs, or any domain knowledge needed to understand a scope document."""
    tavily = TavilySearchResults(tavily_api_key=settings.tavily_api_key or "tvly-dummy", max_results=3)
    results = tavily.invoke(query)
    formatted = []
    for r in results:
        formatted.append(f"Source: {r.get('url', 'N/A')}\n{r.get('content', '')}")
    return "\n\n---\n\n".join(formatted)


async def _get_tasks(project_id: int) -> list[dict]:
    async with async_session_factory() as db:
        from sqlalchemy import select
        result = await db.execute(
            select(Task).where(Task.project_id == project_id).order_by(Task.sort_order)
        )
        tasks = list(result.scalars().all())
        return [
            {"id": t.id, "subject": t.subject, "description": t.description or "",
             "estimated_days": t.estimated_days, "sort_order": t.sort_order,
             "approved": t.approved, "status": t.status.value}
            for t in tasks
        ]


async def _update_task(task_id: int, project_id: int, subject: str | None = None,
                       description: str | None = None, estimated_days: int | None = None) -> dict:
    async with async_session_factory() as db:
        from sqlalchemy import select
        result = await db.execute(select(Task).where(Task.id == task_id, Task.project_id == project_id))
        task = result.scalar_one_or_none()
        if not task:
            return {"error": f"Task {task_id} not found"}
        if subject is not None:
            task.subject = subject
        if description is not None:
            task.description = description
        if estimated_days is not None:
            task.estimated_days = estimated_days
        await db.commit()
        return {"id": task.id, "subject": task.subject, "description": task.description,
                "estimated_days": task.estimated_days}


async def _add_task(project_id: int, subject: str, description: str,
                    estimated_days: int, sort_order: int | None = None) -> dict:
    async with async_session_factory() as db:
        task = Task(
            project_id=project_id,
            subject=subject,
            description=description,
            estimated_days=estimated_days,
            status=TaskStatus.todo,
            sort_order=sort_order or 0,
        )
        db.add(task)
        await db.commit()
        await db.refresh(task)
        return {"id": task.id, "subject": task.subject, "description": task.description,
                "estimated_days": task.estimated_days}


async def _delete_task(task_id: int, project_id: int) -> dict:
    async with async_session_factory() as db:
        from sqlalchemy import select
        result = await db.execute(select(Task).where(Task.id == task_id, Task.project_id == project_id))
        task = result.scalar_one_or_none()
        if not task:
            return {"error": f"Task {task_id} not found"}
        await db.delete(task)
        await db.commit()
        return {"deleted": task_id}


TASK_TOOLS = {
    "get_tasks": _get_tasks,
    "update_task": _update_task,
    "add_task": _add_task,
    "delete_task": _delete_task,
}

AGENT_TOOLS = [web_search]

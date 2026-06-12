from datetime import date, timedelta
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.models import Task, TaskDependency, NonWorkingDay


async def get_gantt_data_for_project(db: AsyncSession, project_id: int) -> list[dict]:
    result = await db.execute(
        select(Task)
        .options(selectinload(Task.predecessors).selectinload(TaskDependency.predecessor))
        .where(Task.project_id == project_id, Task.approved == True)
        .order_by(Task.sort_order)
    )
    tasks = list(result.scalars().all())
    return await _compute_gantt_tasks(tasks, db)


async def get_dashboard_gantt(db: AsyncSession) -> list[dict]:
    result = await db.execute(
        select(Task)
        .options(selectinload(Task.predecessors).selectinload(TaskDependency.predecessor))
        .where(Task.approved == True)
        .order_by(Task.project_id, Task.sort_order)
    )
    tasks = list(result.scalars().all())
    return await _compute_gantt_tasks(tasks, db)


async def _compute_gantt_tasks(tasks: list[Task], db: AsyncSession) -> list[dict]:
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

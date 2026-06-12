from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.services.task_service import get_tasks_by_project
from src.services.gantt_service import get_dashboard_gantt, get_gantt_data_for_project
from src.schemas import TaskRead

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


@router.get("/project/{project_id}", response_model=list[TaskRead])
async def list_project_tasks(project_id: int, db: AsyncSession = Depends(get_db)):
    return await get_tasks_by_project(db, project_id)


@router.get("/gantt", response_model=list)
async def get_gantt(project_id: int | None = None, db: AsyncSession = Depends(get_db)):
    if project_id:
        return await get_gantt_data_for_project(db, project_id)
    return await get_dashboard_gantt(db)

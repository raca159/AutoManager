from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.services.task_service import get_tasks_by_session, get_tasks_by_project
from src.services.gantt_service import get_gantt_data
from src.schemas import TaskRead, GanttResponse

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


@router.get("/session/{session_id}", response_model=list[TaskRead])
async def list_session_tasks(session_id: int, db: AsyncSession = Depends(get_db)):
    return await get_tasks_by_session(db, session_id)


@router.get("/project/{project_id}/gantt", response_model=GanttResponse)
async def get_project_gantt(project_id: int, db: AsyncSession = Depends(get_db)):
    tasks_data = await get_gantt_data(db, project_id)
    return GanttResponse(tasks=tasks_data)

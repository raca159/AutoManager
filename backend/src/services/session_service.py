import uuid
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.models import Session, SessionStatus
from src.schemas import SessionCreate


async def create_session(db: AsyncSession, data: SessionCreate) -> Session:
    session = Session(
        project_id=data.project_id,
        input_document_text=data.input_document_text,
        thread_id=uuid.uuid4(),
        status=SessionStatus.pending,
    )
    db.add(session)
    await db.flush()
    return session


async def get_session(db: AsyncSession, session_id: int) -> Session | None:
    result = await db.execute(select(Session).where(Session.id == session_id))
    return result.scalar_one_or_none()


async def get_sessions_by_project(db: AsyncSession, project_id: int) -> list[Session]:
    result = await db.execute(
        select(Session).where(Session.project_id == project_id).order_by(Session.created_at.desc())
    )
    return list(result.scalars().all())


async def update_session_status(db: AsyncSession, session_id: int, status: SessionStatus) -> Session | None:
    session = await get_session(db, session_id)
    if session:
        session.status = status
        await db.flush()
    return session

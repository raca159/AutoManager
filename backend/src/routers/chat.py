from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.database import get_db
from src.models import ChatMessage
from src.schemas import ChatMessageCreate, ChatMessageRead

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.get("/project/{project_id}", response_model=list[ChatMessageRead])
async def get_chat_messages(project_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(ChatMessage).where(ChatMessage.project_id == project_id).order_by(ChatMessage.created_at)
    )
    return list(result.scalars().all())


@router.post("/project/{project_id}", response_model=ChatMessageRead, status_code=201)
async def create_chat_message(project_id: int, data: ChatMessageCreate, db: AsyncSession = Depends(get_db)):
    msg = ChatMessage(project_id=project_id, sender="sme", content=data.content)
    db.add(msg)
    await db.flush()
    return msg

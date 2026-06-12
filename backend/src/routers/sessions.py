from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

import asyncio
from src.database import get_db, async_session_factory
from src.models import Session, SessionStatus, Task, TaskStatus
from src.schemas import SessionCreate, SessionRead, SessionStateRead, ResumePayload
from src.services.session_service import create_session, get_session, get_sessions_by_project, update_session_status
from src.services.task_service import create_tasks_from_agent_output, get_tasks_by_session
from src.services.knowledge_service import search_similar_knowledge, format_knowledge_context, create_knowledge_entry
from src.agent.state import AgentState
from langgraph.types import Command
from src.agent.graph import build_graph
from src.config import settings

router = APIRouter(prefix="/api/sessions", tags=["sessions"])

_graph = None


async def get_graph():
    global _graph
    if _graph is None:
        import psycopg
        from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver

        conn = await psycopg.AsyncConnection.connect(settings.graph_checkpointer_conn_string)
        await conn.set_autocommit(True)
        checkpointer = AsyncPostgresSaver(conn=conn)
        await checkpointer.setup()
        _graph = build_graph(checkpointer=checkpointer)
    return _graph


async def _run_agent(session_id: int, project_id: int, input_doc: str, thread_id: str):
    async with async_session_factory() as db:
        graph = await get_graph()
        knowledge_context = ""
        try:
            similar = await search_similar_knowledge(db, input_doc)
            knowledge_context = format_knowledge_context(similar)
        except Exception:
            pass
        initial_state: AgentState = {
            "session_id": session_id,
            "thread_id": thread_id,
            "input_document": input_doc,
            "web_search_results": [],
            "knowledge_context": knowledge_context,
            "generated_tasks": [],
            "selected_task_id": None,
            "sme_feedback": None,
            "final_decision": None,
            "chat_history": [],
        }
        config = {"configurable": {"thread_id": thread_id}}
        await update_session_status(db, session_id, SessionStatus.processing)
        try:
            final = await asyncio.wait_for(graph.ainvoke(initial_state, config), timeout=120)
        except asyncio.TimeoutError:
            await update_session_status(db, session_id, SessionStatus.failed)
            return
        if final.get("generated_tasks"):
            await create_tasks_from_agent_output(db, session_id, project_id, final["generated_tasks"])
        await update_session_status(db, session_id, SessionStatus.reviewing)
        await db.commit()


@router.post("/", status_code=201)
async def create_and_start_session(data: SessionCreate, background_tasks: BackgroundTasks, db: AsyncSession = Depends(get_db)):
    session = await create_session(db, data)
    await db.commit()  # Commit before background task runs (otherwise FK violation)
    background_tasks.add_task(_run_agent, session.id, session.project_id, session.input_document_text, str(session.thread_id))
    return SessionRead.from_orm(session)


@router.get("/")
async def list_sessions(project_id: int, db: AsyncSession = Depends(get_db)):
    sessions = await get_sessions_by_project(db, project_id)
    return [SessionRead.from_orm(s) for s in sessions]


@router.get("/{session_id}")
async def get_session_detail(session_id: int, db: AsyncSession = Depends(get_db)):
    session_obj = await get_session(db, session_id)
    if not session_obj:
        raise HTTPException(status_code=404, detail="Session not found")
    return SessionRead.from_orm(session_obj)


@router.get("/{session_id}/state", response_model=SessionStateRead)
async def get_session_state(session_id: int, db: AsyncSession = Depends(get_db)):
    session_obj = await get_session(db, session_id)
    if not session_obj:
        raise HTTPException(status_code=404, detail="Session not found")
    graph = await get_graph()
    config = {"configurable": {"thread_id": str(session_obj.thread_id)}}
    snapshot = await graph.aget_state(config)
    tasks = await get_tasks_by_session(db, session_id)
    interrupted = snapshot.next is not None and len(snapshot.next) > 0
    return SessionStateRead(
        session_id=session_obj.id, status=session_obj.status.value,
        interrupted=interrupted, tasks=tasks,
    )


@router.post("/{session_id}/resume", response_model=SessionStateRead)
async def resume_session(session_id: int, payload: ResumePayload, db: AsyncSession = Depends(get_db)):
    session_obj = await get_session(db, session_id)
    if not session_obj:
        raise HTTPException(status_code=404, detail="Session not found")
    graph = await get_graph()
    config = {"configurable": {"thread_id": str(session_obj.thread_id)}}
    resume_data = {"action": payload.action, "task_id": payload.task_id, "message": payload.message}
    if payload.action in ("approve_all", "reject_all"):
        await update_session_status(db, session_id, SessionStatus.completed)
        tasks = await get_tasks_by_session(db, session_id)
        for task in tasks:
            task.status = TaskStatus.completed
            task.approved = payload.action == "approve_all"
        await db.flush()
        if payload.action == "approve_all":
            tasks_md = "\n".join([f"- **{t.subject}** ({t.estimated_days}d): {t.description}" for t in tasks])
            estimates = [{"subject": t.subject, "estimated_days": t.estimated_days} for t in tasks]
            try:
                await create_knowledge_entry(db, session_obj.id, session_obj.input_document_text, tasks_md, estimates)
            except Exception:
                pass
    await graph.ainvoke(Command(resume=resume_data), config)
    tasks = await get_tasks_by_session(db, session_id)
    return SessionStateRead(
        session_id=session_obj.id, status=session_obj.status.value,
        interrupted=False, tasks=tasks,
    )

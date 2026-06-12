import uuid
import asyncio

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from src.database import get_db, async_session_factory
from src.models import Project, ProjectStatus, Task as TaskModel, TaskStatus, ChatMessage, MessageSender
from src.schemas import (
    ProjectCreate, ProjectRead, ProjectStatusUpdate,
    ProjectStateRead, ResumePayload,
)
from src.services.task_service import create_tasks_from_agent_output, get_tasks_by_project
from src.services.knowledge_service import search_similar_knowledge, format_knowledge_context, create_knowledge_entry
from src.agent.state import AgentState
from langgraph.types import Command
from src.agent.graph import build_graph
from src.config import settings

router = APIRouter(prefix="/api/projects", tags=["projects"])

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


async def _run_agent(project_id: int, input_doc: str, thread_id: str):
    async with async_session_factory() as db:
        graph = await get_graph()
        knowledge_context = ""
        try:
            similar = await search_similar_knowledge(db, input_doc)
            knowledge_context = format_knowledge_context(similar)
        except Exception:
            pass
        initial_state: AgentState = {
            "project_id": project_id,
            "thread_id": thread_id,
            "input_document": input_doc,
            "web_search_results": [],
            "knowledge_context": knowledge_context,
            "generated_tasks": [],
            "sme_feedback": None,
            "final_decision": None,
            "chat_history": [],
        }
        config = {"configurable": {"thread_id": thread_id}}
        try:
            final = await asyncio.wait_for(graph.ainvoke(initial_state, config), timeout=120)
        except (asyncio.TimeoutError, Exception):
            async with async_session_factory() as update_db:
                result = await update_db.execute(select(Project).where(Project.id == project_id))
                p = result.scalar_one_or_none()
                if p:
                    p.status = ProjectStatus.todo
                    await update_db.commit()
            return
        if final.get("generated_tasks"):
            await create_tasks_from_agent_output(db, project_id, final["generated_tasks"])
        result = await db.execute(select(Project).where(Project.id == project_id))
        project = result.scalar_one_or_none()
        if project:
            project.status = ProjectStatus.review
        await db.commit()


@router.post("/", response_model=ProjectRead, status_code=201)
async def create_project(data: ProjectCreate, db: AsyncSession = Depends(get_db)):
    project = Project(name=data.name, description=data.description)
    db.add(project)
    await db.flush()
    tasks = await get_tasks_by_project(db, project.id)
    return ProjectRead(
        id=project.id, name=project.name, description=project.description,
        status=project.status.value, approved=project.approved, thread_id=project.thread_id,
        task_count=len(tasks), settings=project.settings,
        created_at=project.created_at, updated_at=project.updated_at,
    )


@router.get("/", response_model=list[ProjectRead])
async def list_projects(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Project).order_by(Project.updated_at.desc()))
    projects = list(result.scalars().all())
    out = []
    for p in projects:
        tasks = await get_tasks_by_project(db, p.id)
        out.append(ProjectRead(
            id=p.id, name=p.name, description=p.description,
            status=p.status.value, approved=p.approved, thread_id=p.thread_id,
            task_count=len(tasks), settings=p.settings,
            created_at=p.created_at, updated_at=p.updated_at,
        ))
    return out


@router.get("/{project_id}", response_model=ProjectRead)
async def get_project(project_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    tasks = await get_tasks_by_project(db, project_id)
    return ProjectRead(
        id=project.id, name=project.name, description=project.description,
        status=project.status.value, approved=project.approved, thread_id=project.thread_id,
        task_count=len(tasks), settings=project.settings,
        created_at=project.created_at, updated_at=project.updated_at,
    )


@router.put("/{project_id}/status", response_model=ProjectRead)
async def update_project_status(project_id: int, data: ProjectStatusUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    old_status = project.status
    new_status = ProjectStatus(data.status)
    project.status = new_status

    if old_status == ProjectStatus.todo and new_status == ProjectStatus.working:
        project.thread_id = uuid.uuid4()
        await db.commit()
        asyncio.create_task(_run_agent(project_id, project.description, str(project.thread_id)))
    elif new_status == ProjectStatus.todo:
        project.thread_id = None
        project.approved = False

    await db.commit()
    await db.refresh(project)
    tasks = await get_tasks_by_project(db, project_id)
    return ProjectRead(
        id=project.id, name=project.name, description=project.description,
        status=project.status.value, approved=project.approved, thread_id=project.thread_id,
        task_count=len(tasks), settings=project.settings,
        created_at=project.created_at, updated_at=project.updated_at,
    )


@router.get("/{project_id}/state", response_model=ProjectStateRead)
async def get_project_state(project_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if not project.thread_id:
        tasks = await get_tasks_by_project(db, project_id)
        return ProjectStateRead(
            project_id=project.id, status=project.status.value,
            approved=project.approved, interrupted=False, tasks=tasks,
        )
    graph = await get_graph()
    config = {"configurable": {"thread_id": str(project.thread_id)}}
    try:
        snapshot = await graph.aget_state(config)
        interrupted = snapshot.next is not None and len(snapshot.next) > 0
    except Exception:
        interrupted = False
    tasks = await get_tasks_by_project(db, project_id)
    return ProjectStateRead(
        project_id=project.id, status=project.status.value,
        approved=project.approved, interrupted=interrupted, tasks=tasks,
    )


@router.post("/{project_id}/resume", response_model=ProjectStateRead)
async def resume_project(project_id: int, payload: ResumePayload, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if not project.thread_id:
        raise HTTPException(status_code=400, detail="No active agent thread")
    graph = await get_graph()
    config = {"configurable": {"thread_id": str(project.thread_id)}}
    resume_data = {"action": payload.action, "message": payload.message}

    if payload.action in ("approve_all", "reject_all"):
        project.status = ProjectStatus.completed
        project.approved = payload.action == "approve_all"
        tasks = await get_tasks_by_project(db, project_id)
        for task in tasks:
            task.status = TaskStatus.completed
            task.approved = payload.action == "approve_all"
        await db.flush()
        if payload.action == "approve_all":
            tasks_md = "\n".join([f"- **{t.subject}** ({t.estimated_days}d): {t.description}" for t in tasks])
            estimates = [{"subject": t.subject, "estimated_days": t.estimated_days} for t in tasks]
            try:
                await create_knowledge_entry(db, project_id, project.description, tasks_md, estimates)
            except Exception:
                pass
    await graph.ainvoke(Command(resume=resume_data), config)

    # Save agent chat responses from the graph state to the DB
    if payload.action == "chat" and payload.message:
        try:
            snapshot = await graph.aget_state(config)
            chat_history = snapshot.values.get("chat_history", [])
            for msg in chat_history:
                if msg.get("role") == "agent":
                    exists = await db.execute(
                        select(ChatMessage).where(
                            ChatMessage.project_id == project_id,
                            ChatMessage.sender == MessageSender.agent,
                            ChatMessage.content == msg["content"],
                        )
                    )
                    if not exists.scalar_one_or_none():
                        db.add(ChatMessage(
                            project_id=project_id,
                            sender=MessageSender.agent,
                            content=msg["content"],
                        ))
            await db.commit()
        except Exception:
            pass

    tasks = await get_tasks_by_project(db, project_id)
    return ProjectStateRead(
        project_id=project.id, status=project.status.value,
        approved=project.approved, interrupted=False, tasks=tasks,
    )


@router.delete("/{project_id}", status_code=204)
async def delete_project(project_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    await db.delete(project)
    await db.flush()

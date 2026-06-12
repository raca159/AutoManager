import json
from openai import OpenAI
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.config import settings
from src.models import KnowledgeBaseEntry

_client = None


def get_openai_client():
    global _client
    if _client is None:
        _client = OpenAI(api_key=settings.openai_api_key or "sk-dummy")
    return _client


async def create_knowledge_entry(db: AsyncSession, project_id: int, input_text: str, tasks_markdown: str, estimates_json: list[dict]) -> KnowledgeBaseEntry:
    entry = KnowledgeBaseEntry(
        project_id=project_id,
        input_text=input_text,
        tasks_markdown=tasks_markdown,
        estimates_json=estimates_json,
    )
    db.add(entry)
    await db.flush()
    return entry


async def search_similar_knowledge(db: AsyncSession, query_text: str, limit: int = 3) -> list[KnowledgeBaseEntry]:
    result = await db.execute(
        select(KnowledgeBaseEntry).order_by(KnowledgeBaseEntry.created_at.desc()).limit(limit)
    )
    return list(result.scalars().all())


def format_knowledge_context(entries: list[KnowledgeBaseEntry]) -> str:
    if not entries:
        return "No similar past projects found."
    lines = ["Similar past projects:"]
    for i, entry in enumerate(entries, 1):
        lines.append(f"\n--- Project {i} ---")
        lines.append(f"Input: {entry.input_text[:500]}")
        lines.append(f"Tasks: {entry.tasks_markdown[:1000]}")
        lines.append(f"Estimates: {json.dumps(entry.estimates_json)[:500]}")
    return "\n".join(lines)

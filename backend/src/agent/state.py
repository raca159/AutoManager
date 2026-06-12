from typing import TypedDict


class TaskSchema(TypedDict):
    subject: str
    description: str
    estimated_days: int
    dependencies: list[int]


class AgentState(TypedDict):
    session_id: int
    thread_id: str
    input_document: str
    web_search_results: list[str]
    knowledge_context: str
    generated_tasks: list[TaskSchema]
    selected_task_id: int | None
    sme_feedback: dict | None
    final_decision: str | None
    chat_history: list[dict]

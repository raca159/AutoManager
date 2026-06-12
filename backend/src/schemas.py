from datetime import date, datetime
from uuid import UUID
from pydantic import BaseModel, Field


class ProjectCreate(BaseModel):
    name: str = Field(max_length=255)
    description: str | None = None
    identifier: str = Field(max_length=255)


class ProjectRead(BaseModel):
    id: int
    name: str
    description: str | None
    identifier: str
    status: str
    settings: dict
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}


class SessionCreate(BaseModel):
    project_id: int
    input_document_text: str


class SessionRead(BaseModel):
    id: int
    project_id: int
    status: str
    input_document_text: str
    thread_id: UUID
    metadata: dict = {}
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}

    @classmethod
    def from_orm(cls, obj):
        d = {c.name: getattr(obj, c.name) for c in obj.__table__.columns}
        d["metadata"] = obj.metadata_
        return cls(**d)


class SessionStateRead(BaseModel):
    session_id: int
    status: str
    interrupted: bool
    tasks: list["TaskRead"]


class TaskCreate(BaseModel):
    subject: str = Field(max_length=255)
    description: str | None = None
    estimated_days: int = Field(gt=0)
    parent_id: int | None = None
    sort_order: int = 0


class TaskRead(BaseModel):
    id: int
    session_id: int
    project_id: int
    parent_id: int | None
    subject: str
    description: str | None
    estimated_days: int
    status: str
    approved: bool
    sort_order: int
    start_date: date | None
    due_date: date | None
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}


class TaskUpdate(BaseModel):
    subject: str | None = None
    description: str | None = None
    estimated_days: int | None = Field(default=None, gt=0)
    parent_id: int | None = None
    sort_order: int | None = None


class TaskDependencyRead(BaseModel):
    id: int
    predecessor_id: int
    successor_id: int
    dependency_type: str
    lag_days: int
    model_config = {"from_attributes": True}


class ChatMessageCreate(BaseModel):
    content: str


class ChatMessageRead(BaseModel):
    id: int
    session_id: int
    task_id: int | None
    sender: str
    content: str
    metadata: dict = {}
    created_at: datetime
    model_config = {"from_attributes": True}

    @classmethod
    def from_orm(cls, obj):
        d = {c.name: getattr(obj, c.name) for c in obj.__table__.columns}
        d["metadata"] = obj.metadata_
        return cls(**d)


class ResumePayload(BaseModel):
    action: str
    task_id: int | None = None
    message: str | None = None


class GanttTask(BaseModel):
    id: int
    name: str
    start: str
    end: str
    progress: int
    dependencies: list[int]


class GanttResponse(BaseModel):
    tasks: list[GanttTask]

from datetime import date, datetime
from uuid import UUID
from pydantic import BaseModel, Field


class ProjectCreate(BaseModel):
    name: str = Field(max_length=255)
    description: str


class ProjectRead(BaseModel):
    id: int
    name: str
    description: str
    status: str
    approved: bool
    thread_id: UUID | None
    task_count: int = 0
    settings: dict
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}


class ProjectStatusUpdate(BaseModel):
    status: str


class ProjectStateRead(BaseModel):
    project_id: int
    status: str
    approved: bool
    interrupted: bool
    tasks: list["TaskRead"]


class TaskCreate(BaseModel):
    subject: str = Field(max_length=255)
    description: str | None = None
    estimated_days: int = Field(gt=0)
    sort_order: int = 0


class TaskRead(BaseModel):
    id: int
    project_id: int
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
    project_id: int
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
    action: str  # "chat", "approve_all", "reject_all"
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


class DashboardGanttResponse(BaseModel):
    projects: list[dict]

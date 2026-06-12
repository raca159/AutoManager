# Agentic Ticket Planning System — Design Spec (Revised)

## Overview

A system that transforms a project description into a planned task breakdown with time estimates, managed through a Kanban pipeline (Todo → Working → Review → Completed) and visualized on a Gantt chart. Built with LangGraph (Python), React/TypeScript SPA, and PostgreSQL + pgvector.

Core principle: **Projects are the primary entity**. No intermediate "session" layer. A user creates a project with a name and description, the AI generates a task breakdown with estimates, the user reviews and approves via chat, and approved projects appear on the Gantt chart.

## Architecture

```
React SPA (TypeScript + Vite)
    ↕ HTTP
FastAPI (Python)
    ↕ SQLAlchemy + asyncpg
PostgreSQL + pgvector
    ↕ LangGraph PostgresSaver (checkpoints)
```

### Key Architectural Decisions

- **Projects flow through Kanban** — a project's status determines which Kanban column it appears in
- **No `sessions` table** — projects store `thread_id` directly for LangGraph checkpointing. Reduces schema complexity and eliminates unnecessary join indirection
- **LangGraph state machine** for the agent workflow — each project gets one LangGraph thread. Graph nodes: `ingest` → `break_down` → `human_review` → `finalize` / `reject`
- **PostgresSaver checkpointer** persists graph state per project so review sessions survive page reloads
- **`@hello-pangea/dnd`** for Kanban drag-and-drop on projects
- **Frappe Gantt** for Gantt chart rendering — main dashboard, always visible
- **AI runs on Kanban move** — dragging a project to "Working" triggers the LangGraph agent

## Database Schema

### `projects` — primary entity, flows through Kanban

```sql
CREATE TYPE project_status AS ENUM ('todo', 'working', 'review', 'completed');

CREATE TABLE projects (
    id              BIGSERIAL PRIMARY KEY,
    name            VARCHAR(255) NOT NULL,
    description     TEXT NOT NULL,
    status          project_status NOT NULL DEFAULT 'todo',
    approved        BOOLEAN NOT NULL DEFAULT FALSE,
    thread_id       UUID UNIQUE,               -- set when moved to Working
    settings        JSONB NOT NULL DEFAULT '{}',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

- `status` = Kanban column. User can drag Todo → Working → Review. Completed is terminal (auto-set on approve/reject).
- `approved` = sub-status within Completed. Only `approved=true` projects appear in Gantt.
- `thread_id` = LangGraph thread UUID, set when project enters Working state.
- `description` = the user's input that AI breaks into tasks.

### `tasks` — generated tasks, Gantt source

```sql
CREATE TYPE task_status AS ENUM ('todo', 'working', 'review', 'completed');

CREATE TABLE tasks (
    id              BIGSERIAL PRIMARY KEY,
    project_id      BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    subject         VARCHAR(255) NOT NULL,
    description     TEXT,
    estimated_days  INTEGER NOT NULL CHECK (estimated_days > 0),
    status          task_status NOT NULL DEFAULT 'todo',
    approved        BOOLEAN NOT NULL DEFAULT FALSE,
    sort_order      INTEGER NOT NULL DEFAULT 0,
    start_date      DATE,
    due_date        DATE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tasks_project ON tasks(project_id);
CREATE INDEX idx_tasks_approved ON tasks(approved) WHERE approved = TRUE;
```

- No `session_id`, no `parent_id` (unless subtasks needed later).
- `approved` = inherits from project. All tasks get approved/rejected together.
- `start_date` / `due_date` = calculated by gantt_service based on dependencies + non-working days.

### `task_dependencies` — predecessor/successor for Gantt

Same as before. FK to `tasks.id`.

### `chat_messages` — Review step SME/agent collaboration

```sql
CREATE TYPE message_sender AS ENUM ('agent', 'sme');

CREATE TABLE chat_messages (
    id              BIGSERIAL PRIMARY KEY,
    project_id      BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    sender          message_sender NOT NULL,
    content         TEXT NOT NULL,
    metadata        JSONB NOT NULL DEFAULT '{}',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_chat_project ON chat_messages(project_id);
```

- No `session_id`, no `task_id`. The chat is about the project's overall task breakdown.
- Simpler: a clean conversation per project during review.

### `knowledge_base` — feedback loop with pgvector

Same schema as before but FK to `project_id` instead of `session_id`.

### `non_working_days` — calendar for working-day arithmetic

Same as before.

## Agent Architecture (LangGraph)

### State

```python
class AgentState(TypedDict):
    project_id: int
    thread_id: str
    input_document: str          # project.description
    generated_tasks: list[TaskSchema]
    sme_feedback: dict | None
    final_decision: str | None   # "approved" | "rejected"
    chat_history: list[dict]     # [{"role": "sme"|"agent", "content": "..."}]
```

### Graph Nodes

```
START → ingest → break_down → persist → human_review → decision
                                                       │
                                               ┌───────┼────────┐
                                               │       │        │
                                             chat   approve  reject
                                               │       │        │
                                               └───────┘        │
                                                       │        │
                                                       └──┬─────┘
                                                          │
                                                        END
```

| Node | Behavior |
|------|----------|
| `ingest` | Receives project description. Optionally searches web if LLM determines more context is needed. |
| `break_down` | Single LLM call: decomposes description into tasks with day estimates and dependency indices. Outputs structured JSON. |
| `persist` | Writes generated tasks to DB with `project_id`, `status=todo`. |
| `human_review` | `interrupt()` — pauses graph. Sends task breakdown to frontend. Waits for SME. |
| `chat_response` | Generates agent reply in the review chat loop. |
| `finalize` | Sets `project.approved=true`, `project.status=completed`. Sets `tasks.approved=true`. Calculates `start_date`/`due_date` from dependencies. Creates knowledge_base entry. |
| `reject` | Sets `project.approved=false`, `project.status=completed`. `tasks.approved=false`. |

### Human-in-the-Loop (interrupt)

The `human_review` node uses `interrupt()` which pauses graph execution. The SPA detects the interrupt state via `GET /api/projects/{id}/state` and enters the Review view. SME actions are submitted via `POST /api/projects/{id}/resume` with `Command(resume=...)`.

## Frontend (React SPA)

### Views

```
Gantt (main dashboard, always visible)
    ↑
Create Project button (top of page)
    ↑
Kanban Board (secondary view or side panel)
    ↑
Project Detail (modal/drawer on card click)
    ↑
Review Chat (split pane within Project Detail)
```

### Gantt View (main dashboard)

- Always visible, spans the full page
- Hierarchical rows: **Project name** (group header) → **Tasks** (indented)
- Columns = days (today → future based on approved tasks)
- Bar length = task `estimated_days` mapped to `start_date` → `due_date`
- Only shows projects where `status=completed` AND `approved=true`
- Auto-removes a project when all its tasks' due dates have passed
- Dependency arrows from `task_dependencies`
- Read-only — source of truth is Kanban approval

### Kanban Board

- 4 columns: **Todo** → **Working** → **Review** → **Completed**
- Cards = **projects** (not tasks). Shows project name and a badge with task count.
- User-created projects land in **Todo**
- Drag to **Working** → API triggers LangGraph agent to generate task breakdown
- When agent finishes → auto-moves to **Review**
- Review shows split pane: task breakdown (left) + chat (right)
- Approve or Reject → moves to **Completed** column
- Within Completed, approved shows green checkmark, rejected shows red X

### Project Detail (modal/drawer)

Opens when user clicks a project card in Kanban:
- **Top**: Project title + description (from user input)
- **Middle**: AI-generated task list (subject, description, estimated_days) in a clean table/list
- **Bottom** (if in Review): Chat panel for approve/reject/discuss

### Review Chat

- Task breakdown visible alongside chat
- Chat messages between agent and user
- Actions: "Approve All" and "Reject All" buttons

## API Endpoints

### Projects

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/projects` | List all projects |
| POST | `/api/projects` | Create project (name + description) |
| PUT | `/api/projects/{id}/status` | Update status (dragged in Kanban) |
| GET | `/api/projects/{id}/state` | Get project state + tasks + interrupt status |
| POST | `/api/projects/{id}/resume` | Resume graph (chat/approve/reject) |
| GET | `/api/projects/{id}/gantt` | Get Gantt data for a project |

### Tasks

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/projects/{id}/tasks` | Get tasks for a project |

### Chat

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/projects/{id}/chat` | Get chat messages for a project |

## Data Flow Summary

```
USER CREATES PROJECT (name + description)
    ↓  project.status = 'todo'
Project appears in Todo column
    ↓  user drags to Working
PUT /projects/{id}/status → status = 'working'
    ↓  background task
LangGraph thread starts (thread_id generated, saved on project)
    ├── ingest → break_down → persist
    ↓  tasks written to DB, project.status = 'review'
Project appears in Review column
    ↓  user clicks → sees Project Detail with task breakdown
GET /projects/{id}/state → returns tasks + interrupt payload
    ↓  user chats / approves / rejects
POST /projects/{id}/resume
    ↓  graph resumes
finalize: approved=true, dates calculated → knowledge_base entry
    OR
reject: approved=false
    ↓  project.status = 'completed'
In Gantt (if approved): project + tasks shown as hierarchical rows
```

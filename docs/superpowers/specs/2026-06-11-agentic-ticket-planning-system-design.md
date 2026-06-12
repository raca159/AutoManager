# Agentic Ticket Planning System — Design Spec

## Overview

A system that automatically breaks engineering scope documents into tasks with time estimates, managed through a Kanban-style human-in-the-loop review flow and visualized on a Gantt chart. Built with LangGraph (Python), React/TypeScript SPA, and PostgreSQL + pgvector.

## Architecture

```
React SPA (TypeScript + Vite)
    ↕ HTTP + WebSocket
FastAPI (Python)
    ↕ SQLAlchemy + psycopg
PostgreSQL + pgvector
    ↕ LangGraph PostgresSaver (checkpoints)
```

### Key Architectural Decisions

- **LangGraph state machine** for the agent workflow — Kanban states (Todo/Working/Review/Completed) map directly to graph nodes
- **PostgresSaver checkpointer** persists graph state so sessions survive page reloads — each session gets a UUID `thread_id`
- **postgres + pgvector** for both application data and vector similarity search
- **`@hello-pangea/dnd`** for drag-and-drop Kanban
- **Frappe Gantt** (MIT-licensed, lightweight) for Gantt chart rendering

## Database Schema

### `projects` — top-level container

```sql
CREATE TABLE projects (
    id              BIGSERIAL PRIMARY KEY,
    name            VARCHAR(255) NOT NULL,
    description     TEXT,
    identifier      VARCHAR(255) NOT NULL UNIQUE,
    status          VARCHAR(50) NOT NULL DEFAULT 'active',
    settings        JSONB NOT NULL DEFAULT '{}',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### `sessions` — one per document upload / agent run

```sql
CREATE TYPE session_status AS ENUM ('pending', 'processing', 'reviewing', 'completed', 'failed');

CREATE TABLE sessions (
    id                  BIGSERIAL PRIMARY KEY,
    project_id          BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    status              session_status NOT NULL DEFAULT 'pending',
    input_document_text TEXT NOT NULL,
    thread_id           UUID NOT NULL UNIQUE,
    metadata            JSONB NOT NULL DEFAULT '{}',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sessions_project ON sessions(project_id);
CREATE INDEX idx_sessions_thread ON sessions(thread_id);
```

### `tasks` — generated tasks, Kanban state, Gantt source

```sql
CREATE TYPE task_status AS ENUM ('todo', 'working', 'review', 'completed');

CREATE TABLE tasks (
    id              BIGSERIAL PRIMARY KEY,
    session_id      BIGINT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    project_id      BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    parent_id       BIGINT REFERENCES tasks(id) ON DELETE CASCADE,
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

CREATE INDEX idx_tasks_session ON tasks(session_id);
CREATE INDEX idx_tasks_project ON tasks(project_id);
CREATE INDEX idx_tasks_parent ON tasks(parent_id);
CREATE INDEX idx_tasks_status ON tasks(status);
CREATE INDEX idx_tasks_approved ON tasks(approved) WHERE approved = TRUE;
```

### `task_dependencies` — predecessor/successor for Gantt

```sql
CREATE TYPE dependency_type AS ENUM (
    'finish_to_start',
    'finish_to_finish',
    'start_to_start',
    'start_to_finish'
);

CREATE TABLE task_dependencies (
    id              BIGSERIAL PRIMARY KEY,
    predecessor_id  BIGINT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    successor_id    BIGINT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
    dependency_type dependency_type NOT NULL DEFAULT 'finish_to_start',
    lag_days        INTEGER NOT NULL DEFAULT 0,
    UNIQUE (predecessor_id, successor_id, dependency_type)
);

CREATE INDEX idx_dep_pred ON task_dependencies(predecessor_id);
CREATE INDEX idx_dep_succ ON task_dependencies(successor_id);
```

### `chat_messages` — Review step SME/agent collaboration

```sql
CREATE TYPE message_sender AS ENUM ('agent', 'sme');

CREATE TABLE chat_messages (
    id              BIGSERIAL PRIMARY KEY,
    session_id      BIGINT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    task_id         BIGINT REFERENCES tasks(id) ON DELETE SET NULL,
    sender          message_sender NOT NULL,
    content         TEXT NOT NULL,
    metadata        JSONB NOT NULL DEFAULT '{}',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_chat_session ON chat_messages(session_id);
```

### `knowledge_base` — feedback loop with pgvector

```sql
CREATE TABLE knowledge_base (
    id              BIGSERIAL PRIMARY KEY,
    session_id      BIGINT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    input_text      TEXT NOT NULL,
    tasks_markdown  TEXT NOT NULL,
    estimates_json  JSONB NOT NULL,
    embedding       VECTOR(1536),
    metadata        JSONB NOT NULL DEFAULT '{}',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_kb_similarity ON knowledge_base USING ivfflat (embedding vector_cosine_ops);
```

### `non_working_days` — calendar for working-day arithmetic

```sql
CREATE TABLE non_working_days (
    id              BIGSERIAL PRIMARY KEY,
    project_id      BIGINT REFERENCES projects(id) ON DELETE CASCADE,
    date            DATE NOT NULL,
    reason          VARCHAR(255),
    UNIQUE (project_id, date)
);
```

### LangGraph-managed tables (auto-created by PostgresSaver.setup())

- `checkpoints` — graph state snapshots per thread_id
- `writes` — intermediate node writes for fault recovery

## Agent Architecture (LangGraph)

### State

```python
class AgentState(TypedDict):
    session_id: int
    thread_id: str
    input_document: str
    web_search_results: list[str]
    generated_tasks: list[TaskSchema]
    selected_task_id: int | None          # which task is being discussed in chat
    sme_feedback: dict | None
    final_decision: str | None            # "approved" | "rejected"
```

### Graph Nodes

```
START → ingest → break_down → persist → work_loop → human_review → decision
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
| `ingest` | Receives scope document. Optionally calls web search tool if LLM determines more domain context is needed. |
| `break_down` | Single LLM call: decomposes scope into tasks with day estimates and dependency relationships. Outputs structured JSON. |
| `persist` | Writes generated tasks to DB with `status=todo`. Transitions to `status=review` after all tasks are written. |
| `work_loop` | Iterates tasks: marks each as `working` briefly, then `review`. Provides visual progression on Kanban. |
| `human_review` | `interrupt()` — pauses graph. Sends full task breakdown as payload. Waits for SME. |
| `chat_loop` | Handles iterative SME conversation within Review. Agent can suggest modifications. |
| `finalize` | Sets `tasks.approved=true`, calculates `start_date`/`due_date` from dependencies + non_working_days, creates knowledge_base entry with embedding. |
| `reject` | Sets `tasks.status=completed` but `approved=false`. No Gantt update, no KB entry. |

### Web Search Tool

A LangChain `web_search` tool wrapped in a `ToolNode`. The agent decides autonomously during `ingest` or `break_down` whether to call it. Results stored in `sessions.metadata` and injected into the LLM context.

### Human-in-the-Loop (interrupt)

The `human_review` node uses `interrupt()` which pauses graph execution. The SPA detects the interrupt state via `GET /api/sessions/{id}/state` and enters the Review view. SME actions are submitted via `POST /api/sessions/{id}/resume` with `Command(resume=...)`.

## Frontend (React SPA)

### Routes

```
/                          → Dashboard (project list)
/projects/:id              → Gantt view (approved tasks)
/sessions/:id/kanban       → Kanban board (active session flow)
/sessions/:id/review       → Review chat (interrupt handler)
```

### Kanban View

- 4 columns: **Todo** → **Working** → **Review** → **Completed**
- Cards show: task subject, estimated_days, dependency count
- Agent auto-moves cards Todo→Working→Review during autonomous processing
- Cards in Review column are highlighted — clicking opens Review chat
- Completed cards show approved (green checkmark) or rejected (red X)

### Gantt View

- Hierarchical rows: Project → Tasks
- Bar length = estimated_days
- Dependency arrows from `task_dependencies`
- Critical path highlighting
- Read-only — source of truth is Kanban approval

### Review Chat (Split Pane)

- Left: scrollable task list (click to select a task for focused discussion)
- Right: chat panel — agent and SME messages
- Agent can propose task modifications inline (split, merge, adjust estimate)
- Actions: "Approve All", "Reject All", "Approve Task", "Reject Task"
- All modifications saved before finalize

## Data Flow Summary

```
SCOPE DOCUMENT UPLOAD
    ↓
session created → LangGraph thread starts (thread_id)
    ↓
ingest (+ optional web search) → break_down → persist
    ↓
Kanban: Todo → Working → Review (agent-driven)
    ↓
human_review: interrupt() — waits for SME
    ↓
SME reviews via chat (modify/approve/reject)
    ↓
finalize: approved tasks → Gantt, KB entry with embedding
    ↓
Future sessions: similarity search on KB for few-shot context
```

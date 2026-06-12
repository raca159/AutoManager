# Architecture

## Overview

The Agentic Ticket Planning System is a full-stack application with three tiers: a React single-page application frontend, a FastAPI backend with an integrated LangGraph agent, and a PostgreSQL database with pgvector for semantic search.

```
┌─────────────────────────────────────────────────────┐
│                    Frontend                          │
│  React 19 SPA (TypeScript + Vite)                    │
│  ┌──────────┐ ┌──────────┐ ┌───────────────────┐   │
│  │ Gantt    │ │  Kanban  │ │  Review Chat      │   │
│  │ Chart    │ │  Board   │ │  (split pane)     │   │
│  └──────────┘ └──────────┘ └───────────────────┘   │
│         │              │              │              │
│         └──────────────┼──────────────┘              │
│                        │ HTTP REST                   │
└────────────────────────┼────────────────────────────┘
                         │
┌────────────────────────┼────────────────────────────┐
│                  Backend                             │
│  FastAPI (Python 3.12)                               │
│  ┌──────────┐ ┌──────────────┐ ┌────────────────┐  │
│  │ Routers  │ │  Services    │ │  LangGraph     │  │
│  │ projects │ │  task_svc    │ │  Agent         │  │
│  │ tasks    │ │  gantt_svc   │ │  (StateGraph)  │  │
│  │ chat     │ │  knowledge   │ │                │  │
│  └──────────┘ └──────────────┘ └────────────────┘  │
│                        │                             │
│                        │ SQLAlchemy (async)           │
└────────────────────────┼────────────────────────────┘
                         │
┌────────────────────────┼────────────────────────────┐
│                   Database                            │
│  PostgreSQL 17 + pgvector                             │
│  ┌──────────┐ ┌──────────┐ ┌──────────────────┐    │
│  │ projects │ │  tasks   │ │  knowledge_base  │    │
│  │ chat_msgs │ │deps/nwd │ │  (embeddings)    │    │
│  └──────────┘ └──────────┘ └──────────────────┘    │
│  ┌──────────────────────────────────────────────┐   │
│  │  LangGraph Checkpointer (PostgresSaver)      │   │
│  └──────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────┘
```

## Frontend Architecture

### Tech Stack

- **React 19.2.6** with **TypeScript 6.0** — type-safe UI
- **Vite 8** — build tool and dev server
- **react-router-dom 7** — client-side routing
- **TanStack React Query 5** — data fetching, caching, mutations
- **shadcn/ui** with **Radix primitives** — accessible UI components
- **Tailwind CSS 4** — utility-first styling
- **Frappe Gantt** — Gantt chart rendering
- **@hello-pangea/dnd** — Kanban drag-and-drop

### Routes

| Path | View | Description |
|------|------|-------------|
| `/` | Gantt Chart | Main dashboard showing all approved projects and their task timelines |
| `/kanban` | Kanban Board | Pipeline view: Todo → Working → Review → Completed |
| `/projects/:id/review` | Review View | Full-page review with task list sidebar and chat panel |

### Data Flow

All API communication goes through the `api/client.ts` fetch wrapper. React Query hooks (`useProjects`, `useTasks`, `useChat`) manage server state with automatic cache invalidation on mutations.

## Backend Architecture

### Tech Stack

- **Python 3.12** — runtime
- **FastAPI** — async web framework with automatic OpenAPI docs at `/docs`
- **SQLAlchemy 2.0** — async ORM with asyncpg driver
- **Alembic** — database migrations
- **LangGraph** — agent state machine with interrupt support
- **OpenAI** — LLM for task breakdown and chat

### API Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/health` | Health check |
| POST | `/api/projects/` | Create project |
| GET | `/api/projects/` | List all projects |
| GET | `/api/projects/{id}` | Get single project |
| PUT | `/api/projects/{id}/status` | Update status (Kanban drag) |
| GET | `/api/projects/{id}/state` | Get project state + LangGraph interrupt status |
| POST | `/api/projects/{id}/resume` | Resume agent (chat/approve/reject) |
| DELETE | `/api/projects/{id}` | Delete project |
| GET | `/api/tasks/project/{project_id}` | List tasks for project |
| GET | `/api/tasks/gantt` | Get Gantt data |
| GET | `/api/chat/project/{project_id}` | Get chat messages |
| POST | `/api/chat/project/{project_id}` | Send chat message |

### Services

#### `task_service.py`
Creates tasks and task_dependencies from LangGraph agent output. Handles batch insertion with sort ordering.

#### `gantt_service.py`
Computes start_date → due_date for tasks respecting:
- Task dependencies (predecessor must finish before successor starts)
- Non-working days (weekends + configured holidays)
- Estimated working days per task

#### `knowledge_service.py`
Manages the knowledge_base table with pgvector embeddings:
- Creates embedding entries on project approval
- Performs cosine similarity search against past project plans
- Formats context for the LangGraph agent

## Agent Architecture (LangGraph)

### State

```python
class AgentState(TypedDict):
    project_id: int
    thread_id: str
    input_document: str
    web_search_results: list[str] | None
    knowledge_context: str | None
    generated_tasks: list[TaskSchema]
    sme_feedback: dict | None
    final_decision: str | None
    chat_history: list[dict]
```

### Graph Flow

```
START → ingest → break_down → persist → human_review → decision
                                               │
                                    ┌──────────┼──────────┐
                                    │          │          │
                                  chat     approve    reject
                                    │          │          │
                                    └──────────┘          │
                                               │          │
                                               └────┬─────┘
                                                    │
                                                  END
```

| Node | Description |
|------|-------------|
| **ingest** | Receives project description. Optionally searches web via Tavily if the LLM determines more context is needed. Queries knowledge base for similar past projects. |
| **break_down** | Single LLM call: decomposes description into structured tasks with day estimates and dependency indices. |
| **persist** | Writes generated tasks to the database. (Routing layer triggers the actual DB write.) |
| **human_review** | Calls `interrupt()` to pause graph execution. Frontend detects the interrupt via `/state` endpoint and shows the review UI. |
| **chat_response** | Generates agent reply in the review chat loop. Has access to task CRUD tools to modify tasks in real time. |
| **finalize** | Sets `project.approved=true`, calculates task dates via `gantt_service`, creates knowledge base entry. |
| **reject** | Sets `project.approved=false`, task approved status follows. |

### Human-in-the-Loop

The `human_review` node uses LangGraph's `interrupt()` mechanism:
1. Graph pauses after `persist` with tasks ready for review
2. Frontend polls `GET /api/projects/{id}/state` and detects the interrupt
3. User reviews tasks in the Project Detail dialog or Review View
4. User sends chat messages or approves/rejects via `POST /api/projects/{id}/resume`
5. Graph resumes from the interrupt with the user's action

## Database Schema

### `projects`
Primary entity. Flows through Kanban columns. Each project stores a `thread_id` for LangGraph checkpointing.

| Column | Type | Description |
|--------|------|-------------|
| `id` | BIGSERIAL PK | Auto-increment ID |
| `name` | VARCHAR(255) | Project name |
| `description` | TEXT | Project description (input to AI) |
| `status` | ENUM('todo','working','review','completed') | Kanban column |
| `approved` | BOOLEAN | Whether the AI breakdown was approved |
| `thread_id` | UUID UNIQUE | LangGraph thread ID for checkpointing |
| `settings` | JSONB | Project-level settings |
| `created_at`/`updated_at` | TIMESTAMPTZ | Timestamps |

### `tasks`
Generated by the AI agent. Source of Gantt chart data.

| Column | Type | Description |
|--------|------|-------------|
| `id` | BIGSERIAL PK | Auto-increment ID |
| `project_id` | BIGINT FK → projects | Parent project |
| `subject` | VARCHAR(255) | Task title |
| `description` | TEXT | Task description |
| `estimated_days` | INTEGER | Days estimated for completion |
| `status` | ENUM('todo','working','review','completed') | Task status |
| `approved` | BOOLEAN | Inherited from project |
| `sort_order` | INTEGER | Display ordering |
| `start_date`/`due_date` | DATE | Computed by gantt_service |

### `task_dependencies`
Predecessor/successor relationships for Gantt dependency arrows.

### `chat_messages`
Conversation history during the review phase. Sender is either `agent` or `sme` (subject matter expert).

### `knowledge_base`
Semantic memory for the agent. Each approved project is embedded using OpenAI embeddings and stored with a `vector(1536)` column for cosine similarity search.

### `non_working_days`
Calendar entries for working-day arithmetic. Supports both global holidays and project-specific days.

## Key Data Flow: Project Creation to Gantt

```
1. User creates project → POST /api/projects
   → project.status = 'todo'
   → appears in Todo column

2. User drags to 'Working' → PUT /api/projects/{id}/status
   → project.status = 'working'
   → thread_id generated, LangGraph thread starts
   → agent: ingest → break_down → persist
   → project.status = 'review' (auto on task creation)

3. Project in Review column
   → Frontend: GET /api/projects/{id}/state
   → Detects interrupt, shows task breakdown + chat

4. User approves → POST /api/projects/{id}/resume
   → Agent: finalize node
   → project.approved = true, status = 'completed'
   → task dates calculated, knowledge_base entry created

5. Project appears on Gantt chart (GET /api/tasks/gantt)
   → Tasks shown with start/due dates and dependency arrows
```

## Security

- API keys are passed via environment variables, never hardcoded
- `.env` files are gitignored — use `.env.example` as a template
- No authentication is currently implemented (add before production deployment)

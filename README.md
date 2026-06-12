# Agentic Ticket Planning System

An AI-powered engineering project planning tool that transforms project descriptions into structured task breakdowns with time estimates, managed through a Kanban pipeline and visualized on a Gantt chart.

## Features

- **AI Task Breakdown** — Describe your project, and a LangGraph agent decomposes it into tasks with day estimates and dependency mapping
- **Kanban Pipeline** — Drag projects through Todo → Working → Review → Completed
- **Human-in-the-Loop Review** — Chat with the AI to refine tasks before approving
- **Gantt Chart** — Visualize approved projects and their task timelines with dependency arrows
- **Knowledge Base** — Past project plans inform future task breakdowns via pgvector similarity search
- **Web Context** — Agent optionally searches the web (Tavily) for additional context during planning

## Architecture

```
┌─────────────┐     ┌─────────────┐     ┌──────────────┐
│  React SPA  │────▶│   FastAPI   │────▶│  PostgreSQL  │
│ (TypeScript │◀────│   (Python)  │◀────│   + pgvector │
│  + Vite)    │     │             │     │              │
└─────────────┘     │ ┌─────────┐ │     │ ┌──────────┐ │
                    │ │LangGraph │ │     │ │LangGraph │ │
                    │ │  Agent   │ │     │ │Checkpoint│ │
                    │ └─────────┘ │     │ └──────────┘ │
                    └─────────────┘     └──────────────┘
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for detailed architecture documentation.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Backend** | Python 3.12, FastAPI |
| **AI/Agent** | LangGraph, LangChain, OpenAI |
| **Database** | PostgreSQL 17 + pgvector |
| **Frontend** | React 19, TypeScript, Vite |
| **UI** | shadcn/ui, Tailwind CSS 4 |
| **Gantt** | Frappe Gantt |
| **D&D** | @hello-pangea/dnd |

## Quick Start (Docker)

### Prerequisites

- [Docker](https://docs.docker.com/get-docker/) and [Docker Compose](https://docs.docker.com/compose/install/)
- An [OpenAI API key](https://platform.openai.com/api-keys)
- A [Tavily API key](https://tavily.com/) (for web search context)

### Setup

1. **Clone the repository**

```bash
git clone <repo-url>
cd ai-course-project-management
```

2. **Configure environment variables**

```bash
cp .env.example .env
```

Edit `.env` and set your API keys:

```env
OPENAI_API_KEY=sk-your-key-here
TAVILY_API_KEY=tvly-your-key-here
```

3. **Start the application**

```bash
docker compose up
```

This starts three services:
- **PostgreSQL + pgvector** on `localhost:5432`
- **Backend API** on `localhost:8000`
- **Frontend** on `localhost:5173`

4. **Open the app**

Visit [http://localhost:5173](http://localhost:5173), create a project, and drag it to "Working" to trigger the AI agent.

### Stopping

```bash
docker compose down
```

To also remove persisted database data:

```bash
docker compose down -v
```

## Manual Setup (Development)

### Prerequisites

- Python 3.12+
- Node.js 22+
- PostgreSQL 17 + pgvector

### Backend

```bash
cd backend

# Create virtual environment
python -m venv .venv
source .venv/bin/activate

# Install dependencies
pip install -e ".[dev]"

# Set up environment
cp .env.example .env
# Edit .env with your API keys and database URLs

# Run migrations
alembic upgrade head

# Start server
uvicorn src.main:app --reload
```

### Frontend

```bash
cd frontend
npm install

# Set API URL (defaults to http://localhost:8000)
cp .env.example .env

# Start dev server
npm run dev
```

### Database

```bash
# Ensure PostgreSQL is running with pgvector extension
# The init script creates the extension and test database
psql -U postgres -f scripts/init-db.sql
```

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `OPENAI_API_KEY` | Yes | — | OpenAI API key |
| `OPENAI_MODEL` | No | `gpt-4o` | OpenAI model name |
| `TAVILY_API_KEY` | Yes | — | Tavily web search API key |
| `DATABASE_URL` | No | `postgresql+asyncpg://postgres:postgres@localhost:5432/ticket_planner` | Async database URL |
| `DATABASE_SYNC_URL` | No | `postgresql+psycopg://postgres:postgres@localhost:5432/ticket_planner` | Sync database URL |
| `GRAPH_CHECKPOINTER_CONN_STRING` | No | `postgresql://postgres:postgres@localhost:5432/ticket_planner?sslmode=disable` | LangGraph checkpointer connection |
| `VITE_API_URL` | No | `http://localhost:8000` | Backend API URL (frontend) |

## How It Works

1. **Create a Project** — Enter a name and description of the work to be planned
2. **Drag to Working** — The project moves to the "Working" column and a LangGraph agent begins processing
3. **AI Task Breakdown** — The agent optionally searches the web for context, consults past project knowledge, and decomposes the description into tasks with day estimates and dependencies
4. **Review & Refine** — The project moves to "Review". View the generated tasks, chat with the AI to make adjustments, then approve or reject
5. **Gantt Visualization** — Approved projects appear on the Gantt chart with task timelines respecting working days and dependencies
6. **Knowledge Accumulation** — Each approved project is stored with embeddings in the knowledge base, improving future breakdowns

## Project Structure

```
├── backend/              # FastAPI backend + LangGraph agent
│   ├── src/
│   │   ├── main.py       # API entry point
│   │   ├── config.py     # Pydantic settings
│   │   ├── models.py     # SQLAlchemy models
│   │   ├── schemas.py    # Pydantic schemas
│   │   ├── routers/      # API route handlers
│   │   ├── agent/        # LangGraph graph definition
│   │   └── services/     # Business logic
│   ├── alembic/          # Database migrations
│   └── tests/            # Pytest test suite
├── frontend/             # React SPA
│   └── src/
│       ├── api/          # API client functions
│       ├── hooks/        # React Query hooks
│       └── components/   # UI components
├── docs/                 # Documentation
├── scripts/              # Utility scripts
└── docker-compose.yml    # Docker Compose configuration
```

## Development

### Running Tests

```bash
# Backend tests
cd backend
pytest

# With coverage
pytest --cov=src --cov-report=term-missing
```

### Code Quality

```bash
# Frontend linting
cd frontend
npm run lint

# Frontend type checking (TODO: currently disabled)
# npm run typecheck
```

### Adding Database Migrations

```bash
cd backend
alembic revision --autogenerate -m "description"
alembic upgrade head
```

## License

MIT

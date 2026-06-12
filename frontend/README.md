# Frontend — Agentic Ticket Planning System

React 19 SPA for the Agentic Ticket Planning System. Built with TypeScript, Vite, shadcn/ui, and TanStack Query.

## Tech Stack

- **React 19** with TypeScript 6
- **Vite 8** — dev server and build
- **react-router-dom 7** — routing
- **TanStack React Query 5** — data fetching and cache management
- **shadcn/ui** (Radix primitives) — UI components
- **Tailwind CSS 4** — styling
- **Frappe Gantt** — Gantt chart visualization
- **@hello-pangea/dnd** — Kanban drag-and-drop

## Routes

| Path | View | Description |
|------|------|-------------|
| `/` | Gantt Chart | Main dashboard — approved projects and task timelines |
| `/kanban` | Kanban Board | Project pipeline: Todo → Working → Review → Completed |
| `/projects/:id/review` | Review View | Review AI-generated tasks and chat with the agent |

## Development

```bash
npm install     # Install dependencies
npm run dev     # Start dev server (port 5173)
npm run build   # TypeScript check + production build
npm run lint    # Run ESLint
npm run preview # Preview production build
```

## Environment

| Variable | Default | Description |
|----------|---------|-------------|
| `VITE_API_URL` | `http://localhost:8000` | Backend API base URL |

## Project Structure

```
src/
├── main.tsx              # Entry point (QueryClient + BrowserRouter)
├── App.tsx               # Route definitions
├── types.ts              # TypeScript interfaces
├── index.css             # Tailwind + CSS variables + Frappe Gantt styles
├── lib/
│   └── utils.ts          # cn() helper
├── api/                  # API client functions
│   ├── client.ts
│   ├── projects.ts
│   ├── tasks.ts
│   └── chat.ts
├── hooks/                # React Query hooks
│   ├── useProjects.ts
│   ├── useTasks.ts
│   └── useChat.ts
└── components/
    ├── ui/               # shadcn/ui primitives
    ├── Layout.tsx        # App shell with nav header
    ├── GanttChart.tsx    # Main Gantt dashboard
    ├── KanbanBoard.tsx   # Kanban pipeline
    ├── ReviewView.tsx    # Project review page
    ├── PageHeader.tsx
    ├── EmptyState.tsx
    ├── SectionCard.tsx
    └── StatusBadge.tsx
```

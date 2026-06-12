# shadcn/ui Redesign — Design Spec

## Overview

Replace the current barebones Tailwind UI with full shadcn/ui components plus a thin app-level component layer for consistency across 5 views (Layout, Dashboard, GanttChart, KanbanBoard, ReviewView).

## Theming & Setup

### shadcn Init

```bash
npx shadcn@latest init
```

- **Style:** `default`
- **Base color:** `neutral`
- **CSS variables:** yes
- Auto-detected: React 19, TypeScript, Tailwind CSS 4

Already installed deps that align with shadcn: `@fontsource-variable/geist`, `lucide-react`, `tailwind-merge`, `clsx`, `tw-animate-css`.

### CSS Variables

Standard neutral shadcn theme with Geist as the base font. The existing `index.css` gets replaced with shadcn's globals.css pattern (`@import "tailwindcss"` + `@theme` directive + CSS variable layer).

### shadcn Components to Install

`button`, `card`, `badge`, `input`, `textarea`, `separator`, `scroll-area`, `skeleton`, `tooltip`, `dialog`, `dropdown-menu`

## App-Level Components

### `PageHeader`
- Props: `title: string`, `description?: string`, `children?: ReactNode`
- Renders: `h1` + `p.text-muted-foreground` + optional action slot
- Used in: Dashboard, GanttChart, KanbanBoard, ReviewView

### `StatusBadge`
- Props: `status: string`, `variant: 'project' | 'session' | 'task'`
- Maps statuses to shadcn `Badge` variant/color:
  - Project: `active` → default/success
  - Session: `pending`→outline, `processing`→secondary (blue), `reviewing`→warning (yellow), `completed`→success (green), `failed`→destructive (red)
  - Task: `todo`→outline, `working`→secondary, `review`→warning, `completed`→success

### `TaskCard`
- Props: `task: Task`, `compact?: boolean`, `isDragging?: boolean`
- Wraps shadcn `Card` with task.subject, estimated_days, approved indicator
- `compact` variant used in ReviewView side panel

### `EmptyState`
- Props: `icon?: LucideIcon`, `title: string`, `description: string`, `action?: ReactNode`
- Used for zero-state messages across views

### `SectionCard`
- Props: `title?: string`, `children: ReactNode`
- Wraps `Card` + `CardHeader`/`CardTitle` + `CardContent`
- Used in Dashboard (New Project form), GanttChart (Scope form, Sessions list)

## Component-by-Component Refinements

### Layout

```
bg-background min-h-screen
  header: bg-background/95 backdrop-blur border-b sticky top-0 z-50
    container flex items-center h-14
      "Ticket Planner" heading
      nav: Button variant="ghost" size="sm" → Dashboard
  main: container py-6
    <Outlet />
```

### Dashboard

```
PageHeader title="Projects" description="Manage your engineering projects..."
  SectionCard title="New Project"
    form with flex gap-3
      Input placeholder="Project name" (flex-1)
      Input placeholder="Identifier (slug)" (w-48)
      Button type="submit" → "Creating..." when pending
  div.space-y-3 (project list)
    Card → CardContent flex justify-between items-center
      div: Link → project.name (font-semibold)
           p.text-sm.text-muted-foreground → identifier
      div.flex items-center gap-2
        StatusBadge variant="project" status={project.status}
        Button variant="outline" size="sm" "Open" → Link to /projects/:id
        Button variant="ghost" size="icon" trash icon → Dialog confirm delete
  EmptyState when no projects
```

### GanttChart

```
PageHeader title={project.name} description="Gantt chart..."
  SectionCard title="Submit Scope Document"
    Textarea rows=4 placeholder="Paste the scope document here..."
    Button type="submit" disabled when loading or empty → "Submitting..." / "Submit"
  SectionCard title="Processing Sessions" (conditional)
    div.space-y-2
      each session: Link + StatusBadge variant="session" + date text
  Card (gantt container)
    CardContent
      div#gantt-ref (frappe-gantt renders here)
  EmptyState when no approved tasks
```

### KanbanBoard

```
PageHeader title="Session Kanban"
  Button "Open Review" → links to /sessions/:id/review (shown when interrupted)
  DragDropContext
    div.flex gap-4 overflow-x-auto
      each status column:
        Card with column-specific bg (via bg-muted variants)
          CardHeader: column label + Badge count
          CardContent: div.space-y-2
            TaskCard each task
```

### ReviewView

```
PageHeader title="Review Tasks"
  (when not interrupted) → EmptyState + Back link

  div.flex gap-4 min-h-[calc(100vh-10rem)]
    ScrollArea w-72 shrink-0 border rounded-lg
      h4 "Tasks ({count})"
      div.space-y-2
        TaskCard compact each task
    Card flex-1 flex flex-col
      ScrollArea flex-1 p-4
        chat messages: agent in bg-muted, user in bg-primary text-primary-foreground
      Separator
      form.flex gap-2 p-3
        Input placeholder="Type a message..."
        Button → Send (with Send icon)
      Separator
      div.flex gap-2 p-3
        Button variant="default" className="flex-1 bg-green-600" → "Approve All"
        Button variant="destructive" className="flex-1" → "Reject All"
```

## Migration Strategy

1. Run `npx shadcn@latest init` — generates `src/lib/utils.ts`, `src/components/ui/`, globals.css
2. Add all needed shadcn components via `npx shadcn@latest add button card ...`
3. Create app-level components: `PageHeader`, `StatusBadge`, `TaskCard`, `EmptyState`, `SectionCard`
4. Refactor each view file in dependency order: Layout → Dashboard → GanttChart → KanbanBoard → ReviewView
5. Verify build: `npm run build`

## What Doesn't Change

- No route changes (same `App.tsx` routes)
- No API changes (same hooks, same data fetching)
- No backend changes
- Drag-and-drop behavior (still `@hello-pangea/dnd`)
- Gantt chart library (still `frappe-gantt`)
- No logic changes — purely UI component swap

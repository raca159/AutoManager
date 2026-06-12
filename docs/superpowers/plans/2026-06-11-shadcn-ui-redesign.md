# shadcn/ui Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace barebones Tailwind UI with full shadcn/ui components plus thin app-level component layer across all 5 views.

**Architecture:** shadcn init generates `src/lib/utils.ts` and `src/components/ui/` with primitives. A small set of app-level components (`PageHeader`, `StatusBadge`, `TaskCard`, `EmptyState`, `SectionCard`) compose these primitives for consistency. Each view file is refactored to use these, preserving all logic and data flow.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui (radix primitives), lucide-react, tailwind-merge, clsx, tw-animate-css

---

### Task 1: Initialize shadcn/ui

**Files:**
- Create: `frontend/src/lib/utils.ts`
- Modify: `frontend/src/index.css`
- Create: `frontend/src/components/ui/` (directory)

- [ ] **Step 1: Run shadcn init**

```bash
cd frontend
npx shadcn@latest init
```

Answers:
- Style: `default`
- Base color: `neutral`
- CSS variables: `yes`
- Defaults for everything else (React, TypeScript, Tailwind v4 auto-detected)

What this does: Creates `src/lib/utils.ts` with `cn()` helper using `clsx` + `tailwind-merge`, creates `src/components/ui/` directory, rewrites `src/index.css` with Tailwind v4 theme variables.

- [ ] **Step 2: Verify init output**

Check that these exist:
- `frontend/src/lib/utils.ts` with `cn()` function
- `frontend/src/index.css` with `@import "tailwindcss"` + `@theme` block + CSS variable layer
- `frontend/src/components/ui/` directory

- [ ] **Step 3: Commit**

```bash
git add frontend/src/lib/utils.ts frontend/src/index.css frontend/src/components/ui/
git commit -m "feat: init shadcn/ui"
```

### Task 2: Install shadcn components

**Files:**
- Create: `frontend/src/components/ui/button.tsx`
- Create: `frontend/src/components/ui/card.tsx`
- Create: `frontend/src/components/ui/badge.tsx`
- Create: `frontend/src/components/ui/input.tsx`
- Create: `frontend/src/components/ui/textarea.tsx`
- Create: `frontend/src/components/ui/separator.tsx`
- Create: `frontend/src/components/ui/scroll-area.tsx`
- Create: `frontend/src/components/ui/skeleton.tsx`
- Create: `frontend/src/components/ui/tooltip.tsx`
- Create: `frontend/src/components/ui/dialog.tsx`
- Create: `frontend/src/components/ui/dropdown-menu.tsx`

- [ ] **Step 1: Install all needed shadcn components**

```bash
cd frontend
npx shadcn@latest add button card badge input textarea separator scroll-area skeleton tooltip dialog dropdown-menu
```

This installs each component into `src/components/ui/` along with its radix dependencies.

- [ ] **Step 2: Verify components installed**

```bash
ls src/components/ui/
```

Expected output: button.tsx, card.tsx, badge.tsx, input.tsx, textarea.tsx, separator.tsx, scroll-area.tsx, skeleton.tsx, tooltip.tsx, dialog.tsx, dropdown-menu.tsx

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/ui/
git commit -m "feat: add shadcn components"
```

### Task 3: Create app-level components

**Files:**
- Create: `frontend/src/components/PageHeader.tsx`
- Create: `frontend/src/components/StatusBadge.tsx`
- Create: `frontend/src/components/TaskCard.tsx`
- Create: `frontend/src/components/EmptyState.tsx`
- Create: `frontend/src/components/SectionCard.tsx`

- [ ] **Step 1: Create `PageHeader.tsx`**

```typescript
import { type ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  description?: string
  children?: ReactNode
}

export default function PageHeader({ title, description, children }: PageHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children && <div className="flex items-center gap-2 shrink-0">{children}</div>}
    </div>
  )
}
```

- [ ] **Step 2: Create `StatusBadge.tsx`**

```typescript
import { Badge } from './ui/badge'

interface StatusBadgeProps {
  status: string
  variant?: 'project' | 'session' | 'task'
}

const projectVariants: Record<string, 'default' | 'outline' | 'secondary' | 'destructive'> = {
  active: 'default',
}

const sessionVariants: Record<string, 'outline' | 'secondary' | 'default' | 'destructive'> = {
  pending: 'outline',
  processing: 'secondary',
  reviewing: 'default',
  completed: 'default',
  failed: 'destructive',
}

const taskVariants: Record<string, 'outline' | 'secondary' | 'default' | 'destructive'> = {
  todo: 'outline',
  working: 'secondary',
  review: 'default',
  completed: 'default',
}

const sessionColors: Record<string, string> = {
  processing: 'border-transparent bg-blue-100 text-blue-700 hover:bg-blue-100',
  reviewing: 'border-transparent bg-yellow-100 text-yellow-700 hover:bg-yellow-100',
  completed: 'border-transparent bg-green-100 text-green-700 hover:bg-green-100',
}

const taskColors: Record<string, string> = {
  review: 'border-transparent bg-yellow-100 text-yellow-700 hover:bg-yellow-100',
  completed: 'border-transparent bg-green-100 text-green-700 hover:bg-green-100',
}

export default function StatusBadge({ status, variant = 'task' }: StatusBadgeProps) {
  const variantMap = variant === 'project' ? projectVariants
    : variant === 'session' ? sessionVariants
    : taskVariants

  const colorMap = variant === 'session' ? sessionColors
    : variant === 'task' ? taskColors
    : {}

  const v = variantMap[status] || 'outline'
  const customClass = colorMap[status] || ''

  return (
    <Badge variant={v} className={customClass || undefined}>
      {status}
    </Badge>
  )
}
```

- [ ] **Step 3: Create `TaskCard.tsx`**

```typescript
import { Card } from './ui/card'
import type { Task } from '../types'

interface TaskCardProps {
  task: Task
  compact?: boolean
  isDragging?: boolean
}

export default function TaskCard({ task, compact, isDragging }: TaskCardProps) {
  if (compact) {
    return (
      <Card className={`p-2.5 text-sm space-y-1 ${isDragging ? 'shadow-lg ring-2 ring-primary' : ''}`}>
        <p className="font-medium leading-snug">{task.subject}</p>
        <p className="text-xs text-muted-foreground">{task.estimated_days} days</p>
        {task.description && (
          <p className="text-xs text-muted-foreground/70 line-clamp-2">{task.description}</p>
        )}
      </Card>
    )
  }

  return (
    <Card className={`p-3 cursor-grab active:cursor-grabbing ${isDragging ? 'shadow-lg ring-2 ring-primary' : 'shadow-sm'}`}>
      <p className="font-medium text-sm">{task.subject}</p>
      <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
        <span>{task.estimated_days}d</span>
        {task.approved === true && <span className="text-green-600">✓</span>}
        {task.approved === false && <span className="text-red-600">✗</span>}
      </div>
    </Card>
  )
}
```

- [ ] **Step 4: Create `EmptyState.tsx`**

```typescript
import { type ReactNode } from 'react'
import { type LucideIcon } from 'lucide-react'

interface EmptyStateProps {
  icon?: LucideIcon
  title: string
  description: string
  action?: ReactNode
}

export default function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      {Icon && <Icon className="h-12 w-12 text-muted-foreground/50 mb-4" />}
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="text-sm text-muted-foreground mt-1 mb-4 max-w-sm">{description}</p>
      {action}
    </div>
  )
}
```

- [ ] **Step 5: Create `SectionCard.tsx`**

```typescript
import { type ReactNode } from 'react'
import { Card, CardHeader, CardTitle, CardContent } from './ui/card'

interface SectionCardProps {
  title?: string
  children: ReactNode
}

export default function SectionCard({ title, children }: SectionCardProps) {
  return (
    <Card>
      {title && (
        <CardHeader>
          <CardTitle className="text-lg">{title}</CardTitle>
        </CardHeader>
      )}
      <CardContent>{children}</CardContent>
    </Card>
  )
}
```

- [ ] **Step 6: Commit**

```bash
git add frontend/src/components/PageHeader.tsx frontend/src/components/StatusBadge.tsx frontend/src/components/TaskCard.tsx frontend/src/components/EmptyState.tsx frontend/src/components/SectionCard.tsx
git commit -m "feat: add app-level shadcn component wrappers"
```

### Task 4: Refactor Layout

**Files:**
- Modify: `frontend/src/components/Layout.tsx`

- [ ] **Step 1: Refactor `Layout.tsx`**

Replace the entire component content with:

```typescript
import { Outlet, Link, useLocation } from 'react-router-dom'
import { Button } from './ui/button'

const navLinks = [
  { to: '/', label: 'Dashboard' },
]

export default function Layout() {
  const { pathname } = useLocation()

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container flex h-14 items-center">
          <div className="flex items-center gap-6">
            <Link to="/" className="font-semibold text-lg tracking-tight">
              Ticket Planner
            </Link>
            <nav className="flex items-center gap-1">
              {navLinks.map((link) => (
                <Button
                  key={link.to}
                  variant={pathname === link.to ? 'default' : 'ghost'}
                  size="sm"
                  asChild
                >
                  <Link to={link.to}>{link.label}</Link>
                </Button>
              ))}
            </nav>
          </div>
        </div>
      </header>
      <main className="container py-6">
        <Outlet />
      </main>
    </div>
  )
}
```

- [ ] **Step 2: Verify the component compiles**

Run: `npx tsc -b --noEmit`
Expected: No type errors

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/Layout.tsx
git commit -m "feat: refactor Layout with shadcn components"
```

### Task 5: Refactor Dashboard

**Files:**
- Modify: `frontend/src/components/Dashboard.tsx`

- [ ] **Step 1: Refactor `Dashboard.tsx`**

Replace the entire component content with:

```typescript
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { useProjects, useCreateProject, useDeleteProject } from '../hooks/useProjects'
import PageHeader from './PageHeader'
import StatusBadge from './StatusBadge'
import EmptyState from './EmptyState'
import SectionCard from './SectionCard'
import { FolderOpen } from 'lucide-react'

export default function Dashboard() {
  const { data: projects, isLoading } = useProjects()
  const createProject = useCreateProject()
  const deleteProject = useDeleteProject()
  const [name, setName] = useState('')
  const [identifier, setIdentifier] = useState('')

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    createProject.mutate({ name, identifier })
    setName('')
    setIdentifier('')
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Projects" description="Manage your engineering projects and processing sessions." />

      <SectionCard title="New Project">
        <form onSubmit={handleCreate} className="flex gap-3">
          <Input
            placeholder="Project name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="max-w-xs"
          />
          <Input
            placeholder="Identifier (slug)"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            required
            className="max-w-[200px]"
          />
          <Button type="submit" disabled={createProject.isPending}>
            {createProject.isPending ? 'Creating...' : 'Create'}
          </Button>
        </form>
      </SectionCard>

      {isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-20 rounded-lg border bg-card animate-pulse" />
          ))}
        </div>
      )}

      {!isLoading && projects?.length === 0 && (
        <EmptyState
          icon={FolderOpen}
          title="No projects yet"
          description="Create one above to get started."
        />
      )}

      <div className="space-y-3">
        {projects?.map((project) => (
          <div key={project.id} className="rounded-lg border bg-card p-4 flex items-center justify-between">
            <div>
              <Link to={`/projects/${project.id}`} className="font-semibold text-lg hover:underline">
                {project.name}
              </Link>
              <p className="text-sm text-muted-foreground">{project.identifier}</p>
            </div>
            <div className="flex items-center gap-3">
              <StatusBadge status={project.status} variant="project" />
              <Button variant="outline" size="sm" asChild>
                <Link to={`/projects/${project.id}`}>Open</Link>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => deleteProject.mutate(project.id)}
                className="text-destructive hover:text-destructive"
              >
                Delete
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify the component compiles**

Run: `npx tsc -b --noEmit`
Expected: No type errors

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/Dashboard.tsx
git commit -m "feat: refactor Dashboard with shadcn components"
```

### Task 6: Refactor GanttChart

**Files:**
- Modify: `frontend/src/components/GanttChart.tsx`

- [ ] **Step 1: Refactor `GanttChart.tsx`**

Replace the entire component content with:

```typescript
import { useState, useEffect, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Button } from './ui/button'
import { Textarea } from './ui/textarea'
import { Card, CardContent } from './ui/card'
import { useProject } from '../hooks/useProjects'
import { useProjectGantt } from '../hooks/useTasks'
import { useSessions, useCreateSession } from '../hooks/useSessions'
import PageHeader from './PageHeader'
import StatusBadge from './StatusBadge'
import EmptyState from './EmptyState'
import SectionCard from './SectionCard'
import { BarChart3 } from 'lucide-react'

export default function GanttChart() {
  const { id } = useParams<{ id: string }>()
  const projectId = Number(id)
  const { data: project } = useProject(projectId)
  const { data: ganttData, isLoading } = useProjectGantt(projectId)
  const { data: sessions } = useSessions(projectId)
  const createSession = useCreateSession()
  const [docText, setDocText] = useState('')
  const ganttRef = useRef<HTMLDivElement>(null)

  const handleSubmitDoc = (e: React.FormEvent) => {
    e.preventDefault()
    createSession.mutate({ project_id: projectId, input_document_text: docText })
    setDocText('')
  }

  useEffect(() => {
    if (!ganttData?.tasks || ganttData.tasks.length === 0) return
    const loadGantt = async () => {
      const Gantt = (await import('frappe-gantt')).default
      if (ganttRef.current) {
        ganttRef.current.innerHTML = '<svg width="100%"></svg>'
        const svg = ganttRef.current.querySelector('svg')!
        new Gantt(svg, ganttData.tasks as never, {
          view_mode: 'Day',
          date_format: 'YYYY-MM-DD',
        })
      }
    }
    loadGantt()
  }, [ganttData])

  return (
    <div className="space-y-6">
      <PageHeader
        title={project?.name || 'Project'}
        description="Gantt chart and scope document submission."
      />

      <SectionCard title="Submit Scope Document">
        <form onSubmit={handleSubmitDoc} className="space-y-3">
          <Textarea
            value={docText}
            onChange={(e) => setDocText(e.target.value)}
            rows={4}
            placeholder="Paste the scope document here..."
          />
          <Button type="submit" disabled={createSession.isPending || !docText.trim()}>
            {createSession.isPending ? 'Submitting...' : 'Submit'}
          </Button>
        </form>
      </SectionCard>

      {sessions && sessions.length > 0 && (
        <SectionCard title="Processing Sessions">
          <div className="space-y-2">
            {sessions.map((s) => (
              <div key={s.id} className="flex items-center gap-3 text-sm">
                <Link to={`/sessions/${s.id}/kanban`} className="font-medium hover:underline">
                  Session #{s.id}
                </Link>
                <StatusBadge status={s.status} variant="session" />
                <span className="text-muted-foreground text-xs">{new Date(s.created_at).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {isLoading && (
        <div className="h-32 rounded-lg border bg-card animate-pulse flex items-center justify-center">
          <p className="text-sm text-muted-foreground">Loading Gantt...</p>
        </div>
      )}

      {!isLoading && ganttData?.tasks.length === 0 && (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              icon={BarChart3}
              title="No approved tasks yet"
              description="Submit a scope document above to start."
            />
          </CardContent>
        </Card>
      )}

      {!isLoading && ganttData && ganttData.tasks.length > 0 && (
        <Card>
          <CardContent className="pt-6">
            <div ref={ganttRef} className="overflow-x-auto" />
          </CardContent>
        </Card>
      )}
    </div>
  )
}
```

- [ ] **Step 2: Verify the component compiles**

Run: `npx tsc -b --noEmit`
Expected: No type errors

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/GanttChart.tsx
git commit -m "feat: refactor GanttChart with shadcn components"
```

### Task 7: Refactor KanbanBoard

**Files:**
- Modify: `frontend/src/components/KanbanBoard.tsx`

- [ ] **Step 1: Refactor `KanbanBoard.tsx`**

Replace the entire component content with:

```typescript
import { useParams, useNavigate } from 'react-router-dom'
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { Card, CardHeader, CardTitle, CardContent } from './ui/card'
import { useSessionState } from '../hooks/useSessions'
import { useSessionTasks } from '../hooks/useTasks'
import type { Task } from '../types'
import PageHeader from './PageHeader'
import TaskCard from './TaskCard'
import StatusBadge from './StatusBadge'

const STATUSES = ['todo', 'working', 'review', 'completed'] as const

function groupByStatus(tasks: Task[]): Record<string, Task[]> {
  const groups: Record<string, Task[]> = { todo: [], working: [], review: [], completed: [] }
  for (const task of tasks) {
    if (groups[task.status]) groups[task.status].push(task)
  }
  return groups
}

const columnLabels: Record<string, string> = {
  todo: 'To Do',
  working: 'Working',
  review: 'Review',
  completed: 'Completed',
}

const columnBg: Record<string, string> = {
  todo: 'bg-muted/50',
  working: 'bg-blue-50/50',
  review: 'bg-yellow-50/50',
  completed: 'bg-green-50/50',
}

export default function KanbanBoard() {
  const { id } = useParams<{ id: string }>()
  const sessionId = Number(id)
  const navigate = useNavigate()
  const { data: sessionState } = useSessionState(sessionId)
  const { data: tasks, isLoading } = useSessionTasks(sessionId)

  const allTasks = tasks || []
  const grouped = groupByStatus(allTasks)

  const handleDragEnd = (_result: DropResult) => {
    /* Agent-driven; drag is visual in MVP */
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Session Kanban" />
        <div className="flex gap-4">
          {STATUSES.map((s) => (
            <div key={s} className="flex-1 min-w-[260px] rounded-lg h-[60vh] bg-muted/50 animate-pulse" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Session Kanban">
        {sessionState?.interrupted && (
          <Button onClick={() => navigate(`/sessions/${sessionId}/review`)}>
            Open Review
          </Button>
        )}
      </PageHeader>

      {sessionState && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span>Status:</span>
          <StatusBadge status={sessionState.status} variant="session" />
          {sessionState.interrupted && (
            <StatusBadge status="reviewing" variant="session" />
          )}
        </div>
      )}

      <DragDropContext onDragEnd={handleDragEnd}>
        <div className="flex gap-4 overflow-x-auto pb-4">
          {STATUSES.map((status) => (
            <Droppable key={status} droppableId={status}>
              {(provided) => (
                <div
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                  className={`flex-1 min-w-[260px] rounded-lg p-3 min-h-[60vh] ${columnBg[status]}`}
                >
                  <div className="flex items-center justify-between mb-3 px-1">
                    <h3 className="font-semibold text-sm">{columnLabels[status]}</h3>
                    <Badge variant="outline">{grouped[status]?.length || 0}</Badge>
                  </div>
                  <div className="space-y-2">
                    {grouped[status]?.map((task, index) => (
                      <Draggable key={task.id} draggableId={String(task.id)} index={index}>
                        {(provided, snapshot) => (
                          <div
                            ref={provided.innerRef}
                            {...provided.draggableProps}
                            {...provided.dragHandleProps}
                            style={provided.draggableProps.style}
                          >
                            <TaskCard task={task} isDragging={snapshot.isDragging} />
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                  </div>
                </div>
              )}
            </Droppable>
          ))}
        </div>
      </DragDropContext>
    </div>
  )
}
```

- [ ] **Step 2: Verify the component compiles**

Run: `npx tsc -b --noEmit`
Expected: No type errors

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/KanbanBoard.tsx
git commit -m "feat: refactor KanbanBoard with shadcn components"
```

### Task 8: Refactor ReviewView

**Files:**
- Modify: `frontend/src/components/ReviewView.tsx`

- [ ] **Step 1: Refactor `ReviewView.tsx`**

Replace the entire component content with:

```typescript
import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Card, CardContent } from './ui/card'
import { Separator } from './ui/separator'
import { ScrollArea } from './ui/scroll-area'
import { useSessionState, useResumeSession } from '../hooks/useSessions'
import { useSessionTasks } from '../hooks/useTasks'
import { useChatMessages, useSendMessage } from '../hooks/useChat'
import PageHeader from './PageHeader'
import TaskCard from './TaskCard'
import EmptyState from './EmptyState'
import { MessageSquare } from 'lucide-react'

export default function ReviewView() {
  const { id } = useParams<{ id: string }>()
  const sessionId = Number(id)
  const navigate = useNavigate()
  const { data: sessionState } = useSessionState(sessionId)
  const { data: tasks } = useSessionTasks(sessionId)
  const { data: messages } = useChatMessages(sessionId)
  const resumeMutation = useResumeSession(sessionId)
  const sendMessage = useSendMessage(sessionId)
  const [input, setInput] = useState('')

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return
    sendMessage.mutate(input)
    setInput('')
  }

  const handleAction = (action: 'approve_all' | 'reject_all') => {
    resumeMutation.mutate({ action }, {
      onSuccess: () => navigate(`/sessions/${sessionId}/kanban`),
    })
  }

  if (!sessionState?.interrupted) {
    return (
      <div className="space-y-6">
        <PageHeader title="Review" />
        <EmptyState
          icon={MessageSquare}
          title="No review pending"
          description="The agent may still be processing."
          action={
            <Button variant="outline" onClick={() => navigate(`/sessions/${sessionId}/kanban`)}>
              Back to Kanban
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Review Tasks" />

      <div className="flex gap-4 h-[calc(100vh-180px)]">
        <ScrollArea className="w-72 shrink-0 border rounded-lg bg-card p-3">
          <h3 className="font-semibold text-sm mb-3">
            Tasks ({tasks?.length || 0})
          </h3>
          <div className="space-y-2">
            {tasks?.map((task) => (
              <TaskCard key={task.id} task={task} compact />
            ))}
          </div>
        </ScrollArea>

        <Card className="flex-1 flex flex-col">
          <ScrollArea className="flex-1 p-4">
            <div className="space-y-3">
              {messages?.map((msg) => (
                <div key={msg.id} className={`flex ${msg.sender === 'sme' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[70%] rounded-lg px-3 py-2 text-sm ${
                    msg.sender === 'agent'
                      ? 'bg-muted text-foreground'
                      : 'bg-primary text-primary-foreground'
                  }`}>
                    <p className="text-xs opacity-70 mb-0.5">
                      {msg.sender === 'agent' ? 'Agent' : 'You'}
                    </p>
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </div>
                </div>
              ))}
              {(!messages || messages.length === 0) && (
                <p className="text-center text-muted-foreground py-8">No messages yet. Chat with the agent or approve/reject.</p>
              )}
            </div>
          </ScrollArea>

          <Separator />

          <form onSubmit={handleSendMessage} className="p-3 flex gap-2">
            <Input
              value={input}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setInput(e.target.value)}
              placeholder="Type a message..."
              className="flex-1"
            />
            <Button type="submit" disabled={sendMessage.isPending} variant="outline">
              Send
            </Button>
          </form>

          <Separator />

          <div className="p-3 flex gap-2">
            <Button
              onClick={() => handleAction('approve_all')}
              disabled={resumeMutation.isPending}
              className="flex-1 bg-green-600 hover:bg-green-700"
            >
              Approve All
            </Button>
            <Button
              onClick={() => handleAction('reject_all')}
              disabled={resumeMutation.isPending}
              variant="destructive"
              className="flex-1"
            >
              Reject All
            </Button>
          </div>
        </Card>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify the component compiles**

Run: `npx tsc -b --noEmit`
Expected: No type errors

- [ ] **Step 3: Commit**

```bash
git add frontend/src/components/ReviewView.tsx
git commit -m "feat: refactor ReviewView with shadcn components"
```

### Task 9: Build verification

**Files:**
- Run: `npm run build`

- [ ] **Step 1: Run the full type check**

```bash
npx tsc -b
```

Expected: No type errors (exit code 0)

- [ ] **Step 2: Run the full build**

```bash
npm run build
```

Expected: Vite outputs bundled files to `dist/` with no errors.

- [ ] **Step 3: Commit any remaining adjustments**

```bash
git add -A
git commit -m "chore: fix type/build issues after shadcn refactor"
```

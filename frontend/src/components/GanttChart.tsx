import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'
import { Card, CardContent } from './ui/card'
import { ScrollArea } from './ui/scroll-area'
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from './ui/dialog'
import { useProjects, useCreateProject } from '../hooks/useProjects'
import { useGanttData } from '../hooks/useTasks'
import PageHeader from './PageHeader'
import EmptyState from './EmptyState'
import { BarChart3, CheckCircle2, ChevronDown, ChevronRight } from 'lucide-react'
import type { GanttTask } from '../types'
// Frappe Gantt CSS is inlined in index.css

export default function GanttChart() {
  const navigate = useNavigate()
  const { data: projects } = useProjects()
  const { data: ganttTasks, isLoading } = useGanttData()
  const createProject = useCreateProject()
  const ganttRef = useRef<HTMLDivElement>(null)
  const ganttInstance = useRef<any>(null)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [expandedProjects, setExpandedProjects] = useState<Set<number>>(new Set())
  const [hoveredTask, setHoveredTask] = useState<GanttTask | null>(null)

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    createProject.mutate({ name: newName, description: newDesc }, {
      onSuccess: () => {
        setNewName('')
        setNewDesc('')
        setDialogOpen(false)
      },
    })
  }

  const approvedProjects = projects?.filter(p => p.status === 'completed' && p.approved) || []

  // Group Gantt tasks by project
  const projectsGantt = ganttTasks?.reduce<Map<number, { name: string; tasks: GanttTask[] }>>((acc, t) => {
    const pid = t.project_id || 0
    if (!acc.has(pid)) {
      const p = projects?.find(pr => pr.id === pid)
      acc.set(pid, { name: p?.name || `Project #${pid}`, tasks: [] })
    }
    acc.get(pid)!.tasks.push(t)
    return acc
  }, new Map()) || new Map()

  useEffect(() => {
    if (!ganttTasks || ganttTasks.length === 0) return
    const loadGantt = async () => {
      const FrappeGantt = (await import('frappe-gantt')).default
      if (ganttRef.current) {
        ganttRef.current.innerHTML = ''
        const container = document.createElement('div')
        container.className = 'gantt-container'
        ganttRef.current.appendChild(container)

        const chart = new FrappeGantt(container, ganttTasks as never, {
          view_mode: 'Day',
          date_format: 'YYYY-MM-DD',
          bar_height: 28,
          padding: 18,
        })
        ganttInstance.current = chart
      }
    }
    loadGantt()
    return () => { ganttInstance.current = null }
  }, [ganttTasks])

  const toggleProject = (pid: number) => {
    setExpandedProjects(prev => {
      const next = new Set(prev)
      if (next.has(pid)) next.delete(pid); else next.add(pid)
      return next
    })
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Project Dashboard" />
        <div className="h-64 rounded-lg border bg-card animate-pulse" />
      </div>
    )
  }

  if (!ganttTasks || ganttTasks.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="Project Dashboard" description="Gantt chart showing all approved projects with tasks.">
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild><Button>New Project</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create Project</DialogTitle>
                <DialogDescription>Enter a project name and description for the AI to break down.</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreate} className="space-y-4">
                <Input placeholder="Project name" value={newName} onChange={(e) => setNewName(e.target.value)} required />
                <Textarea placeholder="Project description — the AI will analyze this" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} rows={5} required />
                <DialogFooter>
                  <Button type="submit" disabled={createProject.isPending}>
                    {createProject.isPending ? 'Creating...' : 'Create'}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </PageHeader>
        <EmptyState icon={BarChart3} title="No projects in Gantt yet"
          description="Create a project and move it through the Kanban pipeline — approved projects appear here."
          action={<Button variant="outline" onClick={() => navigate('/kanban')}>Go to Kanban</Button>} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Project Dashboard" description="Gantt chart showing all approved projects with tasks.">
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild><Button>New Project</Button></DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Project</DialogTitle>
              <DialogDescription>Enter a project name and description for the AI to break down.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4">
              <Input placeholder="Project name" value={newName} onChange={(e) => setNewName(e.target.value)} required />
              <Textarea placeholder="Project description" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} rows={5} required />
              <DialogFooter>
                <Button type="submit" disabled={createProject.isPending}>
                  {createProject.isPending ? 'Creating...' : 'Create'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </PageHeader>

      <div className="grid grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-4 flex items-center gap-3">
            <BarChart3 className="h-8 w-8 text-muted-foreground" />
            <div>
              <p className="text-2xl font-bold">{approvedProjects.length}</p>
              <p className="text-xs text-muted-foreground">Approved Projects</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 flex items-center gap-3">
            <CheckCircle2 className="h-8 w-8 text-green-500" />
            <div>
              <p className="text-2xl font-bold">{ganttTasks?.length || 0}</p>
              <p className="text-xs text-muted-foreground">Approved Tasks</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 flex items-center gap-3">
            <div className="h-8 w-8 rounded bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
              {projects?.length || 0}
            </div>
            <div>
              <p className="text-2xl font-bold">{projects?.filter(p => p.status !== 'completed').length || 0}</p>
              <p className="text-xs text-muted-foreground">Active Projects</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex gap-4">
        {/* Left sidebar: collapsible project list */}
        <Card className="w-64 shrink-0 self-start">
          <CardContent className="p-3">
            <h3 className="text-sm font-semibold mb-2">Projects ({projectsGantt.size})</h3>
            <div className="space-y-1">
              {Array.from(projectsGantt.entries()).map(([pid, group]) => (
                <div key={pid}>
                  <button
                    onClick={() => toggleProject(pid)}
                    className="w-full flex items-center justify-between text-sm px-2 py-1.5 rounded hover:bg-accent text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {expandedProjects.has(pid) ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                      )}
                      <span className="truncate font-medium">{group.name}</span>
                    </div>
                    <span className="text-xs text-muted-foreground shrink-0 ml-1">{group.tasks.length}</span>
                  </button>
                  {expandedProjects.has(pid) && (
                    <div className="ml-4 space-y-0.5">
                      {group.tasks.map((t) => (
                        <div
                          key={t.id}
                          className="text-xs px-2 py-1 rounded hover:bg-accent cursor-default flex items-center justify-between"
                          onMouseEnter={() => setHoveredTask(t)}
                          onMouseLeave={() => setHoveredTask(null)}
                        >
                          <span className="truncate">{t.name}</span>
                          <span className="text-muted-foreground shrink-0 ml-1">
                            {(() => {
                              const s = new Date(t.start)
                              const e = new Date(t.end)
                              return `${(e.getTime() - s.getTime()) / 86400000}d`
                            })()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Gantt chart */}
        <div className="flex-1 min-w-0">
          <Card>
            <CardContent className="pt-6">
              <div ref={ganttRef} className="overflow-x-auto" />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'
import { Card, CardContent } from './ui/card'
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from './ui/dialog'
import { useProjects, useCreateProject } from '../hooks/useProjects'
import { useGanttData } from '../hooks/useTasks'
import PageHeader from './PageHeader'
import EmptyState from './EmptyState'
import { BarChart3, CheckCircle2 } from 'lucide-react'
import type { GanttTask } from '../types'
// Frappe Gantt CSS is inlined in index.css

export default function GanttChart() {
  const navigate = useNavigate()
  const { data: projects } = useProjects()
  const { data: ganttTasks, isLoading } = useGanttData()
  const createProject = useCreateProject()
  const ganttRef = useRef<HTMLDivElement>(null)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)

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

  // Group Gantt tasks by project for hierarchical display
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
      const Gantt = (await import('frappe-gantt')).default
      if (ganttRef.current) {
        ganttRef.current.innerHTML = ''
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        svg.setAttribute('width', '100%')
        svg.setAttribute('height', Math.max(200, ganttTasks.length * 40 + 80).toString())
        ganttRef.current.appendChild(svg)

        new Gantt(svg, ganttTasks as never, {
          view_mode: 'Day',
          date_format: 'YYYY-MM-DD',
          bar_height: 28,
          padding: 18,
        })
      }
    }
    loadGantt()
  }, [ganttTasks])

  return (
    <div className="space-y-6">
      <PageHeader title="Project Dashboard" description="Gantt chart showing all approved projects with tasks.">
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button>New Project</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Project</DialogTitle>
              <DialogDescription>Enter a project name and description for the AI to break down.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4">
              <Input
                placeholder="Project name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
              <Textarea
                placeholder="Project description — this is what the AI will analyze to generate tasks"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                rows={5}
                required
              />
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

      {projectsGantt.size > 0 && (
        <Card>
          <CardContent className="pt-4 space-y-2">
            <h3 className="font-semibold text-sm">Projects</h3>
            {Array.from(projectsGantt.entries()).map(([pid, group]) => (
              <div key={pid} className="flex items-center justify-between text-sm">
                <span className="font-medium">{group.name}</span>
                <span className="text-muted-foreground">{group.tasks.length} tasks</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {isLoading && (
        <div className="h-32 rounded-lg border bg-card animate-pulse flex items-center justify-center">
          <p className="text-sm text-muted-foreground">Loading Gantt...</p>
        </div>
      )}

      {!isLoading && (!ganttTasks || ganttTasks.length === 0) && (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              icon={BarChart3}
              title="No projects in Gantt yet"
              description="Create a project and move it through the Kanban pipeline — approved projects appear here."
              action={
                <Button variant="outline" onClick={() => navigate('/kanban')}>
                  Go to Kanban
                </Button>
              }
            />
          </CardContent>
        </Card>
      )}

      {!isLoading && ganttTasks && ganttTasks.length > 0 && (
        <Card>
          <CardContent className="pt-6">
            <div ref={ganttRef} className="overflow-x-auto" />
          </CardContent>
        </Card>
      )}
    </div>
  )
}

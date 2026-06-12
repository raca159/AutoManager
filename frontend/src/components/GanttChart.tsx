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
import { BarChart3 } from 'lucide-react'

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

  useEffect(() => {
    if (!ganttTasks || ganttTasks.length === 0) return
    const loadGantt = async () => {
      const Gantt = (await import('frappe-gantt')).default
      if (ganttRef.current) {
        ganttRef.current.innerHTML = '<svg width="100%"></svg>'
        const svg = ganttRef.current.querySelector('svg')!
        new Gantt(svg, ganttTasks as never, {
          view_mode: 'Day',
          date_format: 'YYYY-MM-DD',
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

      <div className="flex gap-2 text-sm text-muted-foreground">
        <span>Approved projects: {approvedProjects.length}</span>
        <span>|</span>
        <span>Total tasks: {ganttTasks?.length || 0}</span>
      </div>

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

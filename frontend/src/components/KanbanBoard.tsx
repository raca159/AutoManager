import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { Card, CardContent } from './ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'
import { useQueryClient } from '@tanstack/react-query'
import { useProjects, useCreateProject, useUpdateProjectStatus } from '../hooks/useProjects'
import { useProjectTasks } from '../hooks/useTasks'
import type { Project } from '../types'
import PageHeader from './PageHeader'
import EmptyState from './EmptyState'
import { ClipboardList, MessageSquare, CheckCircle, XCircle } from 'lucide-react'

const COLUMNS = ['todo', 'working', 'review', 'completed'] as const

const columnLabels: Record<string, string> = {
  todo: 'To Do',
  working: 'Working',
  review: 'Review',
  completed: 'Completed',
}

export default function KanbanBoard() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: projects, isLoading } = useProjects()
  const updateStatus = useUpdateProjectStatus()
  const createProject = useCreateProject()
  const [selectedProject, setSelectedProject] = useState<number | null>(null)
  const { data: projectTasks } = useProjectTasks(selectedProject || 0)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [showNewDialog, setShowNewDialog] = useState(false)

  const grouped: Record<string, typeof projects> = { todo: [], working: [], review: [], completed: [] }
  for (const p of projects || []) {
    if (grouped[p.status]) grouped[p.status].push(p)
  }

  const handleDragEnd = (result: DropResult) => {
    if (!result.destination) return
    const projectId = Number(result.draggableId)
    const newStatus = result.destination.droppableId as Project['status']

    // Optimistic update: move project to new column immediately
    queryClient.setQueryData<Project[]>(['projects'], (old) =>
      old?.map((p) => (p.id === projectId ? { ...p, status: newStatus } : p))
    )

    updateStatus.mutate({ id: projectId, status: newStatus }, {
      onError: () => {
        // Revert on failure by refetching
        queryClient.invalidateQueries({ queryKey: ['projects'] })
      },
    })
  }

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    createProject.mutate({ name: newName, description: newDesc }, {
      onSuccess: () => {
        setNewName('')
        setNewDesc('')
        setShowNewDialog(false)
      },
    })
  }

  const selectedProjectData = projects?.find(p => p.id === selectedProject)
  const isReview = selectedProjectData?.status === 'review'

  return (
    <div className="space-y-6">
      <PageHeader title="Projects Kanban" description="Drag projects through the pipeline. Working → AI generates tasks. Review → approve or reject.">
        <Button onClick={() => setShowNewDialog(true)}>New Project</Button>
      </PageHeader>

      <Dialog open={showNewDialog} onOpenChange={setShowNewDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Project</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <Input
              placeholder="Project name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
            <Textarea
              placeholder="Project description — the AI will break this into tasks"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              rows={5}
              required
            />
            <Button type="submit" disabled={createProject.isPending}>
              {createProject.isPending ? 'Creating...' : 'Create'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedProject} onOpenChange={(open) => { if (!open) setSelectedProject(null) }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{selectedProjectData?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium">Description</p>
              <p className="text-sm text-muted-foreground">{selectedProjectData?.description}</p>
            </div>
            {projectTasks && projectTasks.length > 0 && (
              <div>
                <p className="text-sm font-medium mb-2">AI-Generated Tasks ({projectTasks.length})</p>
                <div className="space-y-2">
                  {projectTasks.map((t) => (
                    <Card key={t.id}>
                      <CardContent className="p-3 flex justify-between items-start">
                        <div>
                          <p className="font-medium text-sm">{t.subject}</p>
                          {t.description && <p className="text-xs text-muted-foreground">{t.description}</p>}
                        </div>
                        <Badge>{t.estimated_days}d</Badge>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            )}
            {isReview && (
              <Button onClick={() => navigate(`/projects/${selectedProject}/review`)} className="w-full">
                <MessageSquare className="mr-2 h-4 w-4" />
                Open Review
              </Button>
            )}
            {selectedProjectData?.status === 'completed' && (
              <div className="flex items-center gap-2">
                {selectedProjectData.approved ? (
                  <span className="flex items-center text-green-600"><CheckCircle className="mr-1 h-4 w-4" /> Approved</span>
                ) : (
                  <span className="flex items-center text-red-600"><XCircle className="mr-1 h-4 w-4" /> Rejected</span>
                )}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {isLoading && (
        <div className="flex gap-4">
          {COLUMNS.map((s) => (
            <div key={s} className="flex-1 min-w-[260px] rounded-lg h-[60vh] bg-muted/50 animate-pulse" />
          ))}
        </div>
      )}

      {!isLoading && (!projects || projects.length === 0) && (
        <EmptyState
          icon={ClipboardList}
          title="No projects yet"
          description="Create a project to get started."
        />
      )}

      {projects && projects.length > 0 && (
        <DragDropContext onDragEnd={handleDragEnd}>
          <div className="flex gap-4 overflow-x-auto pb-4">
            {COLUMNS.map((status) => (
              <Droppable key={status} droppableId={status}>
                {(provided) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    className="flex-1 min-w-[260px] rounded-lg p-3 min-h-[60vh] bg-muted/50"
                  >
                    <div className="flex items-center justify-between mb-3 px-1">
                      <h3 className="font-semibold text-sm">{columnLabels[status]}</h3>
                      <Badge variant="outline">{grouped[status]?.length || 0}</Badge>
                    </div>
                    <div className="space-y-2">
                      {grouped[status]?.map((project, index) => (
                        <Draggable key={project.id} draggableId={String(project.id)} index={index}>
                          {(provided, snapshot) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              {...provided.dragHandleProps}
                              style={provided.draggableProps.style as React.CSSProperties}
                              onClick={() => setSelectedProject(project.id)}
                            >
                              <Card className={`cursor-pointer ${snapshot.isDragging ? 'opacity-80 shadow-lg' : ''}`}>
                                <CardContent className="p-3">
                                  <p className="font-medium text-sm">{project.name}</p>
                                  <p className="text-xs text-muted-foreground mt-1">{project.task_count} tasks</p>
                                </CardContent>
                              </Card>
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
      )}
    </div>
  )
}

import { useState, useEffect, useRef } from 'react'
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { Card, CardContent } from './ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'
import { ScrollArea } from './ui/scroll-area'
import { useQueryClient } from '@tanstack/react-query'
import { useProjects, useCreateProject, useUpdateProjectStatus, useResumeProject } from '../hooks/useProjects'
import { useProjectTasks } from '../hooks/useTasks'
import { useChatMessages, useSendMessage } from '../hooks/useChat'
import type { Project } from '../types'
import PageHeader from './PageHeader'
import EmptyState from './EmptyState'
import { ClipboardList, MessageSquare, CheckCircle, XCircle, ChevronDown, ChevronRight, Pencil } from 'lucide-react'

const COLUMNS = ['todo', 'working', 'review', 'completed'] as const

function wasModified(t: { created_at: string; updated_at: string }): boolean {
  return t.created_at !== t.updated_at
}

const columnLabels: Record<string, string> = {
  todo: 'To Do',
  working: 'Working',
  review: 'Review',
  completed: 'Completed',
}

export default function KanbanBoard() {
  const queryClient = useQueryClient()
  const { data: projects, isLoading } = useProjects()
  const updateStatus = useUpdateProjectStatus()
  const createProject = useCreateProject()
  const [selectedProject, setSelectedProject] = useState<number | null>(null)
  const { data: projectTasks } = useProjectTasks(selectedProject || 0)
  const [expandedTasks, setExpandedTasks] = useState<Set<number>>(new Set())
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

    queryClient.setQueryData<Project[]>(['projects'], (old) =>
      old?.map((p) => (p.id === projectId ? { ...p, status: newStatus } : p))
    )

    updateStatus.mutate({ id: projectId, status: newStatus }, {
      onError: () => {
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
  const [showChat, setShowChat] = useState(true)

  const toggleTask = (taskId: number) => {
    setExpandedTasks(prev => {
      const next = new Set(prev)
      if (next.has(taskId)) next.delete(taskId); else next.add(taskId)
      return next
    })
  }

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

      <Dialog open={!!selectedProject} onOpenChange={(open) => { if (!open) { setSelectedProject(null); setExpandedTasks(new Set()) } }}>
        <DialogContent className="!max-w-[90vw] h-[85vh] flex flex-col p-0 gap-0">
          <DialogHeader className="px-6 pt-5 pb-0 shrink-0">
            <div className="flex items-center justify-between">
              <DialogTitle className="text-lg">{selectedProjectData?.name}</DialogTitle>
              <div className="flex items-center gap-3">
                <span className="text-sm text-muted-foreground">{selectedProjectData?.task_count || 0} tasks</span>
                <Badge variant={isReview ? 'default' : 'outline'}>
                  {selectedProjectData?.status}
                </Badge>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 flex min-h-0">
            {/* Left: description + tasks */}
            <div className="flex-1 flex flex-col min-w-0 overflow-auto px-6 pt-3 pb-4 space-y-4">
              <div className="text-sm text-muted-foreground border rounded-lg p-4 bg-muted/30 leading-relaxed">
                {selectedProjectData?.description}
              </div>

              {projectTasks && projectTasks.length > 0 && (
                <div>
                  <p className="text-sm font-medium mb-2">AI-Generated Tasks ({projectTasks.length})</p>
                  <div className="space-y-1">
                    {projectTasks.map((t) => (
                      <div key={t.id}>
                        <button
                          onClick={() => toggleTask(t.id)}
                          className="w-full flex items-center gap-3 px-4 py-3 rounded-lg border bg-card hover:bg-accent/50 text-left cursor-pointer transition-colors"
                        >
                          <span className="shrink-0">
                            {expandedTasks.has(t.id) ? (
                              <ChevronDown className="h-4 w-4 text-muted-foreground" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-muted-foreground" />
                            )}
                          </span>
                          <span className="font-medium text-sm flex-1 leading-snug">{t.subject}</span>
                          {wasModified(t) && (
                            <span className="flex items-center gap-0.5 text-[10px] text-amber-600 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5 shrink-0">
                              <Pencil className="h-3 w-3" />
                              changed
                            </span>
                          )}
                          <span className="text-xs text-muted-foreground shrink-0">Est.</span>
                          <span className="font-semibold text-sm tabular-nums shrink-0 w-10 text-right">{t.estimated_days}d</span>
                        </button>
                        {expandedTasks.has(t.id) && t.description && (
                          <div className="px-11 py-2 text-sm text-muted-foreground border-x border-b rounded-b-lg bg-muted/20 leading-relaxed">
                            {t.description}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedProjectData?.status === 'completed' && (
                <div className="flex items-center justify-center gap-2 py-2">
                  {selectedProjectData.approved ? (
                    <span className="flex items-center text-green-600"><CheckCircle className="mr-1 h-4 w-4" /> Approved</span>
                  ) : (
                    <span className="flex items-center text-red-600"><XCircle className="mr-1 h-4 w-4" /> Rejected</span>
                  )}
                </div>
              )}
            </div>

            {/* Right: chat panel (collapsible) */}
            {isReview && (
              <>
                <div className="w-px bg-border shrink-0" />
                {showChat ? (
                  <div className="min-w-[360px] max-w-[50%] w-[420px] flex flex-col border-l h-full">
                    <InlineReview projectId={selectedProject!} onDone={() => setSelectedProject(null)} onCollapse={() => setShowChat(false)} />
                  </div>
                ) : (
                  <button
                    onClick={() => setShowChat(true)}
                    className="px-2 hover:bg-accent shrink-0 flex items-center border-l"
                    title="Expand chat"
                  >
                    <MessageSquare className="h-4 w-4 text-muted-foreground" />
                  </button>
                )}
              </>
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

import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

function Markdown({ content }: { content: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        pre: ({ children }) => <pre className="bg-muted p-2 rounded text-xs overflow-x-auto my-1">{children}</pre>,
        code: ({ className, children, ...props }) => {
          if (className) return <code className={className} {...props}>{children}</code>
          return <code className="bg-muted px-1 rounded text-xs" {...props}>{children}</code>
        },
        ul: ({ children }) => <ul className="list-disc ml-4 space-y-0.5">{children}</ul>,
        li: ({ children }) => <li>{children}</li>,
        p: ({ children }) => <p className="mb-1 last:mb-0">{children}</p>,
      }}
    >{content}</ReactMarkdown>
  )
}

function InlineReview({ projectId, onDone, onCollapse }: { projectId: number; onDone: () => void; onCollapse?: () => void }) {
  const queryClient = useQueryClient()
  const { data: messages } = useChatMessages(projectId)
  const sendMessage = useSendMessage(projectId)
  const resumeMutation = useResumeProject(projectId)
  const [input, setInput] = useState('')
  const chatEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const refetchTasks = () => {
    queryClient.invalidateQueries({ queryKey: ['tasks', 'project', projectId] })
    queryClient.invalidateQueries({ queryKey: ['projects'] })
  }

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return
    const msg = input
    setInput('')
    sendMessage.mutate(msg, {
      onSuccess: () => {
        resumeMutation.mutate({ action: 'chat', message: msg }, {
          onSuccess: refetchTasks,
        })
      },
    })
  }

  const handleAction = (action: 'approve_all' | 'reject_all') => {
    resumeMutation.mutate({ action }, { onSuccess: onDone })
  }

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2 text-xs font-semibold text-muted-foreground border-b shrink-0 flex items-center justify-between">
        <span>Review Chat</span>
        {onCollapse && (
          <button onClick={onCollapse} className="hover:text-foreground cursor-pointer" title="Collapse chat">
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <ScrollArea className="flex-1 px-3 py-2">
        <div className="space-y-3">
          {messages?.map((msg) => (
            <div key={msg.id} className={`flex ${msg.sender === 'sme' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[90%] rounded-lg px-3 py-2 text-sm leading-relaxed ${
                msg.sender === 'agent'
                  ? 'bg-muted text-foreground'
                  : 'bg-primary text-primary-foreground'
              }`}>
                <p className="text-[10px] opacity-70 mb-0.5 font-medium">
                  {msg.sender === 'agent' ? 'Agent' : 'You'}
                </p>
                <Markdown content={msg.content} />
              </div>
            </div>
          ))}
          <div ref={chatEndRef} />
          {(!messages || messages.length === 0) && (
            <p className="text-xs text-center text-muted-foreground py-8">Chat with the agent then approve or reject below.</p>
          )}
        </div>
      </ScrollArea>

      <form onSubmit={handleSend} className="flex gap-2 px-3 py-2 border-t shrink-0">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Message the agent..."
          className="flex-1 h-8 text-sm"
        />
        <Button type="submit" disabled={sendMessage.isPending} variant="outline" size="sm">
          Send
        </Button>
      </form>

      <div className="flex gap-2 px-3 pb-3 shrink-0">
        <Button
          onClick={() => handleAction('approve_all')}
          disabled={resumeMutation.isPending}
          className="flex-1 h-8 text-sm bg-green-600 hover:bg-green-700"
        >
          Approve
        </Button>
        <Button
          onClick={() => handleAction('reject_all')}
          disabled={resumeMutation.isPending}
          variant="destructive"
          size="sm"
          className="flex-1 h-8 text-sm"
        >
          Reject
        </Button>
      </div>
    </div>
  )
}

import { useParams, useNavigate } from 'react-router-dom'
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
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
                            style={provided.draggableProps.style as React.CSSProperties}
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

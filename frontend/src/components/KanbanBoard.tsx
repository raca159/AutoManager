import { useParams, useNavigate } from 'react-router-dom'
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd'
import { useSessionState } from '../hooks/useSessions'
import { useSessionTasks } from '../hooks/useTasks'
import type { Task } from '../types'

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

const columnColors: Record<string, string> = {
  todo: 'bg-gray-100',
  working: 'bg-blue-50',
  review: 'bg-yellow-50',
  completed: 'bg-green-50',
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

  if (isLoading) return <p className="text-gray-500">Loading tasks...</p>

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Session Kanban</h1>
          <p className="text-gray-500 mt-1">
            Status: {sessionState?.status}
            {sessionState?.interrupted && (
              <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-700">
                Awaiting Review
              </span>
            )}
          </p>
        </div>
        {sessionState?.interrupted && (
          <button
            onClick={() => navigate(`/sessions/${sessionId}/review`)}
            className="bg-gray-900 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-gray-800"
          >
            Open Review
          </button>
        )}
      </div>

      <hr className="border-gray-200" />

      <DragDropContext onDragEnd={handleDragEnd}>
        <div className="flex gap-4 overflow-x-auto pb-4">
          {STATUSES.map((status) => (
            <Droppable key={status} droppableId={status}>
              {(provided) => (
                <div
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                  className={`flex-1 min-w-[260px] rounded-lg p-3 min-h-[60vh] ${columnColors[status]}`}
                >
                  <div className="flex items-center justify-between mb-3 px-1">
                    <h3 className="font-semibold text-sm text-gray-700">{columnLabels[status]}</h3>
                    <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-white text-gray-600">
                      {grouped[status]?.length || 0}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {grouped[status]?.map((task, index) => (
                      <Draggable key={task.id} draggableId={String(task.id)} index={index}>
                        {(provided) => (
                          <div
                            ref={provided.innerRef}
                            {...provided.draggableProps}
                            {...provided.dragHandleProps}
                            className="bg-white border rounded-lg p-3 cursor-grab active:cursor-grabbing shadow-sm"
                            style={provided.draggableProps.style}
                          >
                            <p className="font-medium text-sm text-gray-900">{task.subject}</p>
                            <div className="flex items-center gap-2 mt-1 text-xs text-gray-500">
                              <span>{task.estimated_days}d</span>
                              {task.approved === true && <span className="text-green-600">✓</span>}
                              {task.approved === false && <span className="text-red-600">✗</span>}
                            </div>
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

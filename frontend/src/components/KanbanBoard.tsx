import { useParams, useNavigate } from 'react-router-dom';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import type { DropResult } from '@hello-pangea/dnd';
import { useSessionState } from '../hooks/useSessions';
import { useSessionTasks } from '../hooks/useTasks';
import type { Task } from '../types';

const STATUSES = ['todo', 'working', 'review', 'completed'] as const;

function groupByStatus(tasks: Task[]): Record<string, Task[]> {
  const groups: Record<string, Task[]> = { todo: [], working: [], review: [], completed: [] };
  for (const task of tasks) {
    if (groups[task.status]) groups[task.status].push(task);
  }
  return groups;
}

export default function KanbanBoard() {
  const { id } = useParams<{ id: string }>();
  const sessionId = Number(id);
  const navigate = useNavigate();
  const { data: sessionState } = useSessionState(sessionId);
  const { data: tasks, isLoading } = useSessionTasks(sessionId);

  const allTasks = tasks || [];
  const grouped = groupByStatus(allTasks);

  const handleDragEnd = (_result: DropResult) => {
    /* Agent-driven; user drag is visual only in MVP */
  };

  if (isLoading) return <p>Loading tasks...</p>;

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1>Session Kanban</h1>
        <span style={{ padding: '4px 12px', borderRadius: 12, background: '#f0f0f0' }}>
          Status: {sessionState?.status || 'unknown'}
          {sessionState?.interrupted && ' (awaiting review)'}
        </span>
        {sessionState?.interrupted && (
          <button onClick={() => navigate(`/sessions/${sessionId}/review`)}>Open Review</button>
        )}
      </div>

      <DragDropContext onDragEnd={handleDragEnd}>
        <div style={{ display: 'flex', gap: 16, overflowX: 'auto' }}>
          {STATUSES.map((status) => (
            <Droppable key={status} droppableId={status}>
              {(provided) => (
                <div ref={provided.innerRef} {...provided.droppableProps} style={{ flex: 1, minWidth: 220, background: '#f5f5f5', borderRadius: 8, padding: 8, minHeight: 400 }}>
                  <h3 style={{ textTransform: 'capitalize', margin: '0 0 8px 0', padding: '4px 8px' }}>
                    {status}
                    <span style={{ marginLeft: 8, color: '#999' }}>({grouped[status]?.length || 0})</span>
                  </h3>
                  {grouped[status]?.map((task, index) => (
                    <Draggable key={task.id} draggableId={String(task.id)} index={index}>
                      {(provided) => (
                        <div ref={provided.innerRef} {...provided.draggableProps} {...provided.dragHandleProps}
                          style={{ background: '#fff', border: '1px solid #ddd', borderRadius: 6, padding: 12, marginBottom: 8, ...provided.draggableProps.style }}>
                          <div style={{ fontWeight: 600, marginBottom: 4 }}>{task.subject}</div>
                          <div style={{ fontSize: 13, color: '#666' }}>
                            {task.estimated_days}d
                            {task.approved === true && ' ✓'}
                            {task.approved === false && ' ✗'}
                          </div>
                        </div>
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          ))}
        </div>
      </DragDropContext>
    </div>
  );
}

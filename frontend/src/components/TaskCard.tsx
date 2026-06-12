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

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

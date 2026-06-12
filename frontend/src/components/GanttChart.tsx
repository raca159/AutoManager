import { useState, useEffect, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Button } from './ui/button'
import { Textarea } from './ui/textarea'
import { Card, CardContent } from './ui/card'
import { useProject } from '../hooks/useProjects'
import { useProjectGantt } from '../hooks/useTasks'
import { useSessions, useCreateSession } from '../hooks/useSessions'
import PageHeader from './PageHeader'
import StatusBadge from './StatusBadge'
import EmptyState from './EmptyState'
import SectionCard from './SectionCard'
import { BarChart3 } from 'lucide-react'

export default function GanttChart() {
  const { id } = useParams<{ id: string }>()
  const projectId = Number(id)
  const { data: project } = useProject(projectId)
  const { data: ganttData, isLoading } = useProjectGantt(projectId)
  const { data: sessions } = useSessions(projectId)
  const createSession = useCreateSession()
  const [docText, setDocText] = useState('')
  const ganttRef = useRef<HTMLDivElement>(null)

  const handleSubmitDoc = (e: React.FormEvent) => {
    e.preventDefault()
    createSession.mutate({ project_id: projectId, input_document_text: docText })
    setDocText('')
  }

  useEffect(() => {
    if (!ganttData?.tasks || ganttData.tasks.length === 0) return
    const loadGantt = async () => {
      const Gantt = (await import('frappe-gantt')).default
      if (ganttRef.current) {
        ganttRef.current.innerHTML = '<svg width="100%"></svg>'
        const svg = ganttRef.current.querySelector('svg')!
        new Gantt(svg, ganttData.tasks as never, {
          view_mode: 'Day',
          date_format: 'YYYY-MM-DD',
        })
      }
    }
    loadGantt()
  }, [ganttData])

  return (
    <div className="space-y-6">
      <PageHeader
        title={project?.name || 'Project'}
        description="Gantt chart and scope document submission."
      />

      <SectionCard title="Submit Scope Document">
        <form onSubmit={handleSubmitDoc} className="space-y-3">
          <Textarea
            value={docText}
            onChange={(e) => setDocText(e.target.value)}
            rows={4}
            placeholder="Paste the scope document here..."
          />
          <Button type="submit" disabled={createSession.isPending || !docText.trim()}>
            {createSession.isPending ? 'Submitting...' : 'Submit'}
          </Button>
        </form>
      </SectionCard>

      {sessions && sessions.length > 0 && (
        <SectionCard title="Processing Sessions">
          <div className="space-y-2">
            {sessions.map((s) => (
              <div key={s.id} className="flex items-center gap-3 text-sm">
                <Link to={`/sessions/${s.id}/kanban`} className="font-medium hover:underline">
                  Session #{s.id}
                </Link>
                <StatusBadge status={s.status} variant="session" />
                <span className="text-muted-foreground text-xs">{new Date(s.created_at).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {isLoading && (
        <div className="h-32 rounded-lg border bg-card animate-pulse flex items-center justify-center">
          <p className="text-sm text-muted-foreground">Loading Gantt...</p>
        </div>
      )}

      {!isLoading && ganttData?.tasks.length === 0 && (
        <Card>
          <CardContent className="pt-6">
            <EmptyState
              icon={BarChart3}
              title="No approved tasks yet"
              description="Submit a scope document above to start."
            />
          </CardContent>
        </Card>
      )}

      {!isLoading && ganttData && ganttData.tasks.length > 0 && (
        <Card>
          <CardContent className="pt-6">
            <div ref={ganttRef} className="overflow-x-auto" />
          </CardContent>
        </Card>
      )}
    </div>
  )
}

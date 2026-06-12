import { useState, useEffect, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useProject } from '../hooks/useProjects'
import { useProjectGantt } from '../hooks/useTasks'
import { useSessions, useCreateSession } from '../hooks/useSessions'

const statusColors: Record<string, string> = {
  pending: 'border text-gray-500',
  processing: 'bg-blue-100 text-blue-700',
  reviewing: 'bg-yellow-100 text-yellow-700',
  completed: 'bg-green-100 text-green-700',
  failed: 'border text-red-500',
}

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
      <div>
        <h1 className="text-3xl font-bold text-gray-900">{project?.name || 'Project'}</h1>
        <p className="text-gray-500 mt-1">Gantt chart and scope document submission.</p>
      </div>

      <hr className="border-gray-200" />

      <div className="border rounded-lg p-4 bg-white">
        <h2 className="text-lg font-semibold mb-3">Submit Scope Document</h2>
        <form onSubmit={handleSubmitDoc} className="space-y-3">
          <textarea
            value={docText}
            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setDocText(e.target.value)}
            rows={4}
            placeholder="Paste the scope document here..."
            className="border rounded-md px-3 py-2 text-sm w-full"
          />
          <button
            type="submit"
            disabled={createSession.isPending || !docText.trim()}
            className="bg-gray-900 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
          >
            {createSession.isPending ? 'Submitting...' : 'Submit'}
          </button>
        </form>
      </div>

      {sessions && sessions.length > 0 && (
        <div className="border rounded-lg p-4 bg-white">
          <h2 className="text-lg font-semibold mb-3">Processing Sessions</h2>
          <div className="space-y-2">
            {sessions.map((s) => (
              <div key={s.id} className="flex items-center gap-3 text-sm">
                <Link to={`/sessions/${s.id}/kanban`} className="font-medium hover:underline">
                  Session #{s.id}
                </Link>
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[s.status] || 'border'}`}>
                  {s.status}
                </span>
                <span className="text-gray-400 text-xs">{new Date(s.created_at).toLocaleDateString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {isLoading && <p className="text-gray-500">Loading Gantt...</p>}

      {!isLoading && ganttData?.tasks.length === 0 && (
        <p className="text-gray-500 text-center py-12">
          No approved tasks yet. Submit a scope document above to start.
        </p>
      )}

      <div ref={ganttRef} className="overflow-x-auto" />
    </div>
  )
}

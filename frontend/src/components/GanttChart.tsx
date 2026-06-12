import { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useProject } from '../hooks/useProjects';
import { useProjectGantt } from '../hooks/useTasks';
import { useSessions, useCreateSession } from '../hooks/useSessions';

export default function GanttChart() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const { data: project } = useProject(projectId);
  const { data: ganttData, isLoading } = useProjectGantt(projectId);
  const { data: sessions } = useSessions(projectId);
  const createSession = useCreateSession();
  const [docText, setDocText] = useState('');
  const ganttRef = useRef<HTMLDivElement>(null);

  const handleSubmitDoc = (e: React.FormEvent) => {
    e.preventDefault();
    createSession.mutate({ project_id: projectId, input_document_text: docText });
    setDocText('');
  };

  useEffect(() => {
    if (!ganttData?.tasks || ganttData.tasks.length === 0) return;
    (async () => {
      const FrappeGantt = (await import('frappe-gantt')).default;
      if (ganttRef.current) {
        ganttRef.current.innerHTML = '';
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', '100%');
        ganttRef.current.appendChild(svg);
        const adapted = ganttData.tasks.map((t) => ({
          id: String(t.id),
          name: t.name,
          start: t.start,
          end: t.end,
          progress: t.progress,
          dependencies: t.dependencies.map(String),
        }));
        new (FrappeGantt as unknown as new (...args: unknown[]) => void)(svg, adapted, {
          view_mode: 'Day',
          date_format: 'YYYY-MM-DD',
        });
      }
    })();
  }, [ganttData]);

  return (
    <div>
      <h1>{project?.name || 'Project'} — Gantt Chart</h1>
      <form onSubmit={handleSubmitDoc} style={{ marginBottom: 24, display: 'flex', gap: 8, alignItems: 'flex-end' }}>
        <div style={{ flex: 1 }}>
          <label style={{ display: 'block', marginBottom: 4, fontWeight: 600 }}>Submit Scope Document</label>
          <textarea value={docText} onChange={(e) => setDocText(e.target.value)} rows={3} style={{ width: '100%' }} placeholder="Paste the scope document here..." />
        </div>
        <button type="submit" disabled={createSession.isPending || !docText.trim()} style={{ height: 'fit-content' }}>
          {createSession.isPending ? 'Submitting...' : 'Submit'}
        </button>
      </form>

      {sessions && sessions.length > 0 && (
        <div style={{ marginBottom: 24 }}>
          <h3>Processing Sessions</h3>
          {sessions.map((s) => (
            <div key={s.id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '4px 0' }}>
              <Link to={`/sessions/${s.id}/kanban`}>Session #{s.id}</Link>
              <span style={{ padding: '2px 8px', borderRadius: 12, fontSize: 12, background: s.status === 'reviewing' ? '#fff3cd' : s.status === 'completed' ? '#d4edda' : '#e2e3e5' }}>
                {s.status}
              </span>
              <span style={{ fontSize: 12, color: '#999' }}>{new Date(s.created_at).toLocaleDateString()}</span>
            </div>
          ))}
        </div>
      )}

      {isLoading && <p>Loading...</p>}
      {!isLoading && ganttData?.tasks.length === 0 && (
        <p>No approved tasks yet. Submit a scope document above to start.</p>
      )}
      <div ref={ganttRef} style={{ overflowX: 'auto' }} />
    </div>
  );
}

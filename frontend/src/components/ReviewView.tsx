import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSessionState, useResumeSession } from '../hooks/useSessions';
import { useSessionTasks } from '../hooks/useTasks';
import { useChatMessages, useSendMessage } from '../hooks/useChat';

export default function ReviewView() {
  const { id } = useParams<{ id: string }>();
  const sessionId = Number(id);
  const navigate = useNavigate();
  const { data: sessionState } = useSessionState(sessionId);
  const { data: tasks } = useSessionTasks(sessionId);
  const { data: messages } = useChatMessages(sessionId);
  const resumeMutation = useResumeSession(sessionId);
  const sendMessage = useSendMessage(sessionId);
  const [input, setInput] = useState('');

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    sendMessage.mutate(input);
    setInput('');
  };

  const handleAction = (action: 'approve_all' | 'reject_all') => {
    resumeMutation.mutate({ action }, {
      onSuccess: () => navigate(`/sessions/${sessionId}/kanban`),
    });
  };

  if (!sessionState?.interrupted) {
    return (
      <div>
        <h1>Review</h1>
        <p>No review pending. The agent may still be processing.</p>
        <button onClick={() => navigate(`/sessions/${sessionId}/kanban`)}>Back to Kanban</button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', gap: 16, height: 'calc(100vh - 100px)' }}>
      <div style={{ width: 300, border: '1px solid #ddd', borderRadius: 8, padding: 12, overflowY: 'auto' }}>
        <h3>Tasks ({tasks?.length || 0})</h3>
        {tasks?.map((task) => (
          <div key={task.id} style={{ padding: 8, borderBottom: '1px solid #eee', fontSize: 14 }}>
            <strong>{task.subject}</strong>
            <div style={{ color: '#666' }}>{task.estimated_days} days</div>
            {task.description && <div style={{ fontSize: 12, color: '#999' }}>{task.description}</div>}
          </div>
        ))}
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', border: '1px solid #ddd', borderRadius: 8 }}>
        <div style={{ flex: 1, padding: 12, overflowY: 'auto' }}>
          {messages?.map((msg) => (
            <div key={msg.id} style={{ marginBottom: 12, padding: 8, borderRadius: 6, background: msg.sender === 'agent' ? '#e3f2fd' : '#f5f5f5', alignSelf: msg.sender === 'sme' ? 'flex-end' : 'flex-start', maxWidth: '80%' }}>
              <small style={{ color: '#999' }}>{msg.sender === 'agent' ? 'Agent' : 'You'}</small>
              <p style={{ margin: '4px 0 0 0', whiteSpace: 'pre-wrap' }}>{msg.content}</p>
            </div>
          ))}
          {(!messages || messages.length === 0) && <p style={{ color: '#999' }}>No messages yet.</p>}
        </div>

        <form onSubmit={handleSendMessage} style={{ padding: 12, borderTop: '1px solid #ddd', display: 'flex', gap: 8 }}>
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Type a message..." style={{ flex: 1 }} />
          <button type="submit" disabled={sendMessage.isPending}>Send</button>
        </form>

        <div style={{ padding: 12, borderTop: '1px solid #ddd', display: 'flex', gap: 8 }}>
          <button onClick={() => handleAction('approve_all')} disabled={resumeMutation.isPending}
            style={{ flex: 1, background: '#4caf50', color: '#fff', border: 'none', padding: 10, borderRadius: 6 }}>
            Approve All
          </button>
          <button onClick={() => handleAction('reject_all')} disabled={resumeMutation.isPending}
            style={{ flex: 1, background: '#f44336', color: '#fff', border: 'none', padding: 10, borderRadius: 6 }}>
            Reject All
          </button>
        </div>
      </div>
    </div>
  );
}

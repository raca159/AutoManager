import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useSessionState, useResumeSession } from '../hooks/useSessions'
import { useSessionTasks } from '../hooks/useTasks'
import { useChatMessages, useSendMessage } from '../hooks/useChat'

export default function ReviewView() {
  const { id } = useParams<{ id: string }>()
  const sessionId = Number(id)
  const navigate = useNavigate()
  const { data: sessionState } = useSessionState(sessionId)
  const { data: tasks } = useSessionTasks(sessionId)
  const { data: messages } = useChatMessages(sessionId)
  const resumeMutation = useResumeSession(sessionId)
  const sendMessage = useSendMessage(sessionId)
  const [input, setInput] = useState('')

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return
    sendMessage.mutate(input)
    setInput('')
  }

  const handleAction = (action: 'approve_all' | 'reject_all') => {
    resumeMutation.mutate({ action }, {
      onSuccess: () => navigate(`/sessions/${sessionId}/kanban`),
    })
  }

  if (!sessionState?.interrupted) {
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-bold text-gray-900">Review</h1>
        <p className="text-gray-500">No review pending. The agent may still be processing.</p>
        <button
          onClick={() => navigate(`/sessions/${sessionId}/kanban`)}
          className="border rounded-md px-4 py-2 text-sm hover:bg-gray-50"
        >
          Back to Kanban
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold text-gray-900">Review Tasks</h1>

      <div className="flex gap-4 h-[calc(100vh-180px)]">
        <div className="w-72 shrink-0 border rounded-lg bg-white overflow-y-auto p-3">
          <h3 className="font-semibold text-sm text-gray-700 mb-3">
            Tasks ({tasks?.length || 0})
          </h3>
          <div className="space-y-2">
            {tasks?.map((task) => (
              <div key={task.id} className="border rounded-md p-2.5 text-sm space-y-1">
                <p className="font-medium text-gray-900 leading-snug">{task.subject}</p>
                <p className="text-xs text-gray-500">{task.estimated_days} days</p>
                {task.description && (
                  <p className="text-xs text-gray-400 line-clamp-2">{task.description}</p>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="flex-1 border rounded-lg bg-white flex flex-col">
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages?.map((msg) => (
              <div key={msg.id} className={`flex ${msg.sender === 'sme' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[70%] rounded-lg px-3 py-2 text-sm ${
                  msg.sender === 'agent' ? 'bg-gray-100 text-gray-800' : 'bg-gray-900 text-white'
                }`}>
                  <p className="text-xs opacity-70 mb-0.5">
                    {msg.sender === 'agent' ? 'Agent' : 'You'}
                  </p>
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                </div>
              </div>
            ))}
            {(!messages || messages.length === 0) && (
              <p className="text-center text-gray-400 py-8">No messages yet. Chat with the agent or approve/reject.</p>
            )}
          </div>

          <hr className="border-gray-200" />

          <form onSubmit={handleSendMessage} className="p-3 flex gap-2">
            <input
              value={input}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setInput(e.target.value)}
              placeholder="Type a message..."
              className="border rounded-md px-3 py-2 text-sm flex-1"
            />
            <button
              type="submit"
              disabled={sendMessage.isPending}
              className="border rounded-md px-4 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
            >
              Send
            </button>
          </form>

          <hr className="border-gray-200" />

          <div className="p-3 flex gap-2">
            <button
              onClick={() => handleAction('approve_all')}
              disabled={resumeMutation.isPending}
              className="flex-1 bg-green-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-green-700 disabled:opacity-50"
            >
              Approve All
            </button>
            <button
              onClick={() => handleAction('reject_all')}
              disabled={resumeMutation.isPending}
              className="flex-1 bg-red-600 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-red-700 disabled:opacity-50"
            >
              Reject All
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Card } from './ui/card'
import { Separator } from './ui/separator'
import { ScrollArea } from './ui/scroll-area'
import { useProject, useProjectState, useResumeProject } from '../hooks/useProjects'
import { useProjectTasks } from '../hooks/useTasks'
import { useChatMessages, useSendMessage } from '../hooks/useChat'
import PageHeader from './PageHeader'
import EmptyState from './EmptyState'
import { MessageSquare } from 'lucide-react'

export default function ReviewView() {
  const { id } = useParams<{ id: string }>()
  const projectId = Number(id)
  const navigate = useNavigate()
  const { data: project } = useProject(projectId)
  const { data: projectState } = useProjectState(projectId)
  const { data: tasks } = useProjectTasks(projectId)
  const { data: messages } = useChatMessages(projectId)
  const resumeMutation = useResumeProject(projectId)
  const sendMessage = useSendMessage(projectId)
  const [input, setInput] = useState('')

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return
    sendMessage.mutate(input)
    setInput('')
  }

  const handleAction = (action: 'approve_all' | 'reject_all') => {
    resumeMutation.mutate({ action }, {
      onSuccess: () => navigate('/kanban'),
    })
  }

  if (!projectState?.interrupted) {
    return (
      <div className="space-y-6">
        <PageHeader title="Review" />
        <EmptyState
          icon={MessageSquare}
          title="No review pending"
          description="The agent may still be processing or the project was already resolved."
          action={
            <Button variant="outline" onClick={() => navigate('/kanban')}>
              Back to Kanban
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader title={`Review: ${project?.name || 'Project'}`} />

      <div className="flex gap-4 h-[calc(100vh-180px)]">
        <ScrollArea className="w-72 shrink-0 border rounded-lg bg-card p-3">
          <h3 className="font-semibold text-sm mb-3">
            Tasks ({tasks?.length || 0})
          </h3>
          <div className="space-y-2">
            {tasks?.map((task) => (
              <Card key={task.id} className="p-2">
                <p className="text-sm font-medium">{task.subject}</p>
                <p className="text-xs text-muted-foreground">{task.estimated_days} day{task.estimated_days !== 1 ? 's' : ''}</p>
              </Card>
            ))}
          </div>
        </ScrollArea>

        <Card className="flex-1 flex flex-col">
          <ScrollArea className="flex-1 p-4">
            <div className="space-y-3">
              {messages?.map((msg) => (
                <div key={msg.id} className={`flex ${msg.sender === 'sme' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[70%] rounded-lg px-3 py-2 text-sm ${
                    msg.sender === 'agent'
                      ? 'bg-muted text-foreground'
                      : 'bg-primary text-primary-foreground'
                  }`}>
                    <p className="text-xs opacity-70 mb-0.5">
                      {msg.sender === 'agent' ? 'Agent' : 'You'}
                    </p>
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </div>
                </div>
              ))}
              {(!messages || messages.length === 0) && (
                <p className="text-center text-muted-foreground py-8">No messages yet. Chat with the agent or approve/reject.</p>
              )}
            </div>
          </ScrollArea>

          <Separator />

          <form onSubmit={handleSendMessage} className="p-3 flex gap-2">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type a message..."
              className="flex-1"
            />
            <Button type="submit" disabled={sendMessage.isPending} variant="outline">
              Send
            </Button>
          </form>

          <Separator />

          <div className="p-3 flex gap-2">
            <Button
              onClick={() => handleAction('approve_all')}
              disabled={resumeMutation.isPending}
              className="flex-1 bg-green-600 hover:bg-green-700"
            >
              Approve All
            </Button>
            <Button
              onClick={() => handleAction('reject_all')}
              disabled={resumeMutation.isPending}
              variant="destructive"
              className="flex-1"
            >
              Reject All
            </Button>
          </div>
        </Card>
      </div>
    </div>
  )
}

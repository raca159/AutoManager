import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { useProjects, useCreateProject, useDeleteProject } from '../hooks/useProjects'
import PageHeader from './PageHeader'
import StatusBadge from './StatusBadge'
import EmptyState from './EmptyState'
import SectionCard from './SectionCard'
import { FolderOpen } from 'lucide-react'

export default function Dashboard() {
  const { data: projects, isLoading } = useProjects()
  const createProject = useCreateProject()
  const deleteProject = useDeleteProject()
  const [name, setName] = useState('')
  const [identifier, setIdentifier] = useState('')

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    createProject.mutate({ name, identifier })
    setName('')
    setIdentifier('')
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Projects" description="Manage your engineering projects and processing sessions." />

      <SectionCard title="New Project">
        <form onSubmit={handleCreate} className="flex gap-3">
          <Input
            placeholder="Project name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="max-w-xs"
          />
          <Input
            placeholder="Identifier (slug)"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            required
            className="max-w-[200px]"
          />
          <Button type="submit" disabled={createProject.isPending}>
            {createProject.isPending ? 'Creating...' : 'Create'}
          </Button>
        </form>
      </SectionCard>

      {isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-20 rounded-lg border bg-card animate-pulse" />
          ))}
        </div>
      )}

      {!isLoading && projects?.length === 0 && (
        <EmptyState
          icon={FolderOpen}
          title="No projects yet"
          description="Create one above to get started."
        />
      )}

      <div className="space-y-3">
        {projects?.map((project) => (
          <div key={project.id} className="rounded-lg border bg-card p-4 flex items-center justify-between">
            <div>
              <Link to={`/projects/${project.id}`} className="font-semibold text-lg hover:underline">
                {project.name}
              </Link>
              <p className="text-sm text-muted-foreground">{project.identifier}</p>
            </div>
            <div className="flex items-center gap-3">
              <StatusBadge status={project.status} variant="project" />
              <Button variant="outline" size="sm" asChild>
                <Link to={`/projects/${project.id}`}>Open</Link>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => deleteProject.mutate(project.id)}
                className="text-destructive hover:text-destructive"
              >
                Delete
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

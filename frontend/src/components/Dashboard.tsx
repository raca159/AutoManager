import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Card, CardContent } from './ui/card'
import { Skeleton } from './ui/skeleton'
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from './ui/dialog'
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
            <Skeleton key={i} className="h-20 rounded-lg" />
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
          <Card key={project.id}>
            <CardContent className="p-4 flex items-center justify-between">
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
                <Dialog>
                  <DialogTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                    >
                      Delete
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Delete Project</DialogTitle>
                      <DialogDescription>
                        Are you sure you want to delete "{project.name}"? This action cannot be undone and will remove all associated sessions and tasks.
                      </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                      <DialogTrigger asChild>
                        <Button variant="outline">Cancel</Button>
                      </DialogTrigger>
                      <Button
                        variant="destructive"
                        onClick={() => deleteProject.mutate(project.id)}
                      >
                        Delete
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

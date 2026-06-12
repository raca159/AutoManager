import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useProjects, useCreateProject, useDeleteProject } from '../hooks/useProjects'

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
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Projects</h1>
        <p className="text-gray-500 mt-1">Manage your engineering projects and processing sessions.</p>
      </div>

      <hr className="border-gray-200" />

      <div className="border rounded-lg p-4 bg-white">
        <h2 className="text-lg font-semibold mb-3">New Project</h2>
        <form onSubmit={handleCreate} className="flex gap-3">
          <input
            placeholder="Project name"
            value={name}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
            required
            className="border rounded-md px-3 py-2 text-sm max-w-xs w-full"
          />
          <input
            placeholder="Identifier (slug)"
            value={identifier}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setIdentifier(e.target.value)}
            required
            className="border rounded-md px-3 py-2 text-sm max-w-[200px] w-full"
          />
          <button
            type="submit"
            disabled={createProject.isPending}
            className="bg-gray-900 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
          >
            {createProject.isPending ? 'Creating...' : 'Create'}
          </button>
        </form>
      </div>

      {isLoading && <p className="text-gray-500">Loading projects...</p>}

      {!isLoading && projects?.length === 0 && (
        <p className="text-gray-500 text-center py-12">No projects yet. Create one above.</p>
      )}

      <div className="space-y-3">
        {projects?.map((project) => (
          <div key={project.id} className="border rounded-lg bg-white p-4 flex items-center justify-between">
            <div>
              <Link to={`/projects/${project.id}`} className="font-semibold text-lg hover:underline">
                {project.name}
              </Link>
              <p className="text-sm text-gray-500">{project.identifier}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                project.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
              }`}>
                {project.status}
              </span>
              <Link to={`/projects/${project.id}`}>
                <button className="border rounded-md px-3 py-1.5 text-sm hover:bg-gray-50">Open</button>
              </Link>
              <button
                onClick={() => deleteProject.mutate(project.id)}
                className="text-red-600 hover:text-red-800 text-sm"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

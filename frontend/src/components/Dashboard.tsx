import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useProjects, useCreateProject, useDeleteProject } from '../hooks/useProjects';

export default function Dashboard() {
  const { data: projects, isLoading } = useProjects();
  const createProject = useCreateProject();
  const deleteProject = useDeleteProject();
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    createProject.mutate({ name, identifier });
    setName('');
    setIdentifier('');
  };

  if (isLoading) return <p>Loading projects...</p>;

  return (
    <div>
      <h1>Projects</h1>
      <form onSubmit={handleCreate} style={{ marginBottom: 32, display: 'flex', gap: 8 }}>
        <input placeholder="Project name" value={name} onChange={(e) => setName(e.target.value)} required />
        <input placeholder="Identifier (slug)" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
        <button type="submit" disabled={createProject.isPending}>
          {createProject.isPending ? 'Creating...' : 'Create Project'}
        </button>
      </form>
      <div style={{ display: 'grid', gap: 16 }}>
        {projects?.map((project) => (
          <div key={project.id} style={{ border: '1px solid #ddd', borderRadius: 8, padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <Link to={`/projects/${project.id}`} style={{ fontSize: 18, fontWeight: 600 }}>{project.name}</Link>
              <p style={{ color: '#666', margin: '4px 0 0 0' }}>{project.identifier}</p>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span style={{ padding: '2px 8px', borderRadius: 12, fontSize: 12, background: project.status === 'active' ? '#e6f7e6' : '#f0f0f0', color: project.status === 'active' ? '#1a7f1a' : '#666' }}>
                {project.status}
              </span>
              <Link to={`/projects/${project.id}`} style={{ fontSize: 13 }}>Open →</Link>
              <button onClick={() => deleteProject.mutate(project.id)} style={{ fontSize: 12, color: '#999' }}>Delete</button>
            </div>
          </div>
        ))}
        {projects?.length === 0 && <p>No projects yet. Create one above.</p>}
      </div>
    </div>
  );
}

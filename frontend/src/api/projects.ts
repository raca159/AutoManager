import { api } from './client';
import type { Project } from '../types';

export const projectsApi = {
  list: () => api.get<Project[]>('/api/projects/'),
  get: (id: number) => api.get<Project>(`/api/projects/${id}`),
  create: (data: { name: string; identifier: string; description?: string }) =>
    api.post<Project>('/api/projects/', data),
  delete: (id: number) => api.delete(`/api/projects/${id}`),
};

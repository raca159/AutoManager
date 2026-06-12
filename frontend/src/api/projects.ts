import { api } from './client';
import type { Project, ProjectState, ResumePayload } from '../types';

export const projectsApi = {
  list: () => api.get<Project[]>('/api/projects/'),
  get: (id: number) => api.get<Project>(`/api/projects/${id}`),
  create: (data: { name: string; description: string }) =>
    api.post<Project>('/api/projects/', data),
  updateStatus: (id: number, status: string) =>
    api.put<Project>(`/api/projects/${id}/status`, { status }),
  getState: (id: number) => api.get<ProjectState>(`/api/projects/${id}/state`),
  resume: (id: number, payload: ResumePayload) =>
    api.post<ProjectState>(`/api/projects/${id}/resume`, payload),
  delete: (id: number) => api.delete(`/api/projects/${id}`),
};

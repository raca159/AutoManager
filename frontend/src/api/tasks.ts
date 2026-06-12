import { api } from './client';
import type { Task } from '../types';

export const tasksApi = {
  listByProject: (projectId: number) => api.get<Task[]>(`/api/tasks/project/${projectId}`),
  listGantt: (projectId?: number) => {
    const params = projectId ? `?project_id=${projectId}` : '';
    return api.get<any[]>(`/api/tasks/gantt${params}`);
  },
};

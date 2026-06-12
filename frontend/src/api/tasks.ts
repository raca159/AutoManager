import { api } from './client';
import type { Task, GanttResponse } from '../types';

export const tasksApi = {
  listBySession: (sessionId: number) => api.get<Task[]>(`/api/tasks/session/${sessionId}`),
  listGantt: (projectId: number) => api.get<GanttResponse>(`/api/tasks/project/${projectId}/gantt`),
};

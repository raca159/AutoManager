import { api } from './client';
import type { Session, SessionState, ResumePayload } from '../types';

export const sessionsApi = {
  list: (projectId: number) => api.get<Session[]>(`/api/sessions/?project_id=${projectId}`),
  get: (id: number) => api.get<Session>(`/api/sessions/${id}`),
  create: (data: { project_id: number; input_document_text: string }) =>
    api.post<Session>('/api/sessions/', data),
  getState: (id: number) => api.get<SessionState>(`/api/sessions/${id}/state`),
  resume: (id: number, payload: ResumePayload) =>
    api.post<SessionState>(`/api/sessions/${id}/resume`, payload),
};

import { api } from './client';
import type { ChatMessage } from '../types';

export const chatApi = {
  list: (projectId: number) => api.get<ChatMessage[]>(`/api/chat/project/${projectId}`),
  send: (projectId: number, content: string) =>
    api.post<ChatMessage>(`/api/chat/project/${projectId}`, { content }),
};

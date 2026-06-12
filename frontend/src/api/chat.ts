import { api } from './client';
import type { ChatMessage } from '../types';

export const chatApi = {
  list: (sessionId: number) => api.get<ChatMessage[]>(`/api/chat/session/${sessionId}`),
  send: (sessionId: number, content: string) =>
    api.post<ChatMessage>(`/api/chat/session/${sessionId}`, { content }),
};

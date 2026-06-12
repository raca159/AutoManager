import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { sessionsApi } from '../api/sessions';
import type { ResumePayload } from '../types';

export function useSessions(projectId: number) {
  return useQuery({
    queryKey: ['sessions', projectId],
    queryFn: () => sessionsApi.list(projectId),
    enabled: !!projectId,
  });
}

export function useSessionState(sessionId: number) {
  return useQuery({
    queryKey: ['session-state', sessionId],
    queryFn: () => sessionsApi.getState(sessionId),
    refetchInterval: (query) => (query.state.data?.status === 'processing' ? 2000 : false),
    enabled: !!sessionId,
  });
}

export function useCreateSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sessionsApi.create,
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['sessions', variables.project_id] });
    },
  });
}

export function useResumeSession(sessionId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: ResumePayload) => sessionsApi.resume(sessionId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['session-state', sessionId] });
    },
  });
}

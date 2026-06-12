import { useQuery } from '@tanstack/react-query';
import { tasksApi } from '../api/tasks';

export function useSessionTasks(sessionId: number) {
  return useQuery({
    queryKey: ['tasks', 'session', sessionId],
    queryFn: () => tasksApi.listBySession(sessionId),
    enabled: !!sessionId,
  });
}

export function useProjectGantt(projectId: number) {
  return useQuery({
    queryKey: ['gantt', projectId],
    queryFn: () => tasksApi.listGantt(projectId),
    enabled: !!projectId,
  });
}

import { useQuery } from '@tanstack/react-query';
import { tasksApi } from '../api/tasks';

export function useProjectTasks(projectId: number) {
  return useQuery({
    queryKey: ['tasks', 'project', projectId],
    queryFn: () => tasksApi.listByProject(projectId),
    enabled: !!projectId,
  });
}

export function useGanttData(projectId?: number) {
  return useQuery({
    queryKey: ['gantt', projectId || 'all'],
    queryFn: () => tasksApi.listGantt(projectId),
  });
}

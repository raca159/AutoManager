import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { chatApi } from '../api/chat';

export function useChatMessages(projectId: number) {
  return useQuery({
    queryKey: ['chat', projectId],
    queryFn: () => chatApi.list(projectId),
    enabled: !!projectId,
    refetchInterval: 3000,
  });
}

export function useSendMessage(projectId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (content: string) => chatApi.send(projectId, content),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat', projectId] });
    },
  });
}

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { chatApi } from '../api/chat';

export function useChatMessages(sessionId: number) {
  return useQuery({
    queryKey: ['chat', sessionId],
    queryFn: () => chatApi.list(sessionId),
    enabled: !!sessionId,
    refetchInterval: 3000,
  });
}

export function useSendMessage(sessionId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (content: string) => chatApi.send(sessionId, content),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chat', sessionId] });
    },
  });
}

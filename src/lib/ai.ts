import { requireSupabase } from './supabase';
import type { ChatMessage } from './data';

export async function requestChatReply(conversationId: string, messageId: string): Promise<ChatMessage> {
  const { data, error } = await requireSupabase().functions.invoke('ai-gateway', {
    body: { conversation_id: conversationId, message_id: messageId },
  });
  if (error) {
    const details = typeof error.context?.json === 'function'
      ? await error.context.json().catch(() => null)
      : null;
    throw new Error(details?.error || error.message || 'The AI request failed. Please try again.');
  }
  if (!data?.message || typeof data.message.content !== 'string') {
    throw new Error(data?.error || 'The AI returned an invalid response.');
  }
  return data.message as ChatMessage;
}

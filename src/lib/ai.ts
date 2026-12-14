import { requireSupabase } from './supabase';
import type { ChatMessage } from './data';
import { isUnknownGenerationOutcome, retryAfterSecondsFromResponse } from './retryCooldown';

export class ChatGatewayError extends Error {
  constructor(
    message: string,
    readonly retryAfterSeconds: number | null = null,
    readonly outcomeUnknown = false,
  ) {
    super(message);
    this.name = 'ChatGatewayError';
  }
}

export async function requestChatReply(
  conversationId: string,
  messageId: string,
  options: { retryUnknown?: boolean } = {},
): Promise<ChatMessage> {
  const { data, error } = await requireSupabase().functions.invoke('ai-gateway', {
    body: {
      conversation_id: conversationId,
      message_id: messageId,
      ...(options.retryUnknown ? { retry_unknown: true } : {}),
    },
  });
  if (error) {
    const details = typeof error.context?.json === 'function'
      ? await error.context.json().catch(() => null)
      : null;
    const status = typeof error.context?.status === 'number' ? error.context.status : 0;
    const retryAfterHeader = typeof error.context?.headers?.get === 'function'
      ? error.context.headers.get('Retry-After')
      : null;
    const outcomeUnknown = isUnknownGenerationOutcome(status, details?.code);
    const retryAfterSeconds = outcomeUnknown ? null : retryAfterSecondsFromResponse(
      status,
      details?.retry_after_seconds,
      retryAfterHeader,
    );
    throw new ChatGatewayError(
      details?.error || error.message || 'The AI request failed. Please try again.',
      retryAfterSeconds,
      outcomeUnknown,
    );
  }
  if (!data?.message || typeof data.message.content !== 'string') {
    throw new Error(data?.error || 'The AI returned an invalid response.');
  }
  return data.message as ChatMessage;
}

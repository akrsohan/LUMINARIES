import { parseGeminiResponse } from './provider.ts';

const apiUrl = Deno.env.get('API_URL') || Deno.env.get('SUPABASE_URL');
const serviceKey = Deno.env.get('SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const anonKey = Deno.env.get('ANON_KEY') || Deno.env.get('SUPABASE_ANON_KEY');

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function equal(actual: unknown, expected: unknown, message: string) {
  if (actual !== expected) throw new Error(message);
}

function headers(key = serviceKey!, extra: Record<string, string> = {}) {
  return {
    apikey: key,
    Authorization: 'Bearer ' + key,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function requireJson<T>(response: Response, operation: string): Promise<T> {
  if (!response.ok) throw new Error(operation + ' failed with HTTP ' + response.status);
  return await response.json() as T;
}

async function createUser(email: string): Promise<string> {
  const response = await fetch(apiUrl + '/auth/v1/admin/users', {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ email, password: 'local-test-Only-934!x', email_confirm: true }),
  });
  const body = await requireJson<{ id: string }>(response, 'create local test user');
  return body.id;
}

async function createConversation(userId: string) {
  const response = await fetch(apiUrl + '/rest/v1/conversations', {
    method: 'POST',
    headers: headers(serviceKey!, { Prefer: 'return=representation' }),
    body: JSON.stringify({ user_id: userId, title: 'Local test chat', category: 'Chat' }),
  });
  const [conversation] = await requireJson<Array<{ id: string }>>(response, 'create local test conversation');
  return conversation.id;
}

async function createMessage(userId: string, conversationId: string, content: string) {
  const response = await fetch(apiUrl + '/rest/v1/messages', {
    method: 'POST',
    headers: headers(serviceKey!, { Prefer: 'return=representation' }),
    body: JSON.stringify({ user_id: userId, conversation_id: conversationId, role: 'user', content }),
  });
  const [message] = await requireJson<Array<{ id: string }>>(response, 'create local test message');
  return message.id;
}

async function claim(userId: string, conversationId: string, messageId: string) {
  const response = await fetch(apiUrl + '/rest/v1/rpc/claim_ai_chat_generation', {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ p_user_id: userId, p_conversation_id: conversationId, p_message_id: messageId }),
  });
  return await requireJson<{ status: string; lease_token?: string; assistant_message_id?: string }>(response, 'claim generation');
}

async function rpc(name: string, body: Record<string, unknown>) {
  const response = await fetch(apiUrl + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(body),
  });
  return { response, data: response.ok ? await response.json() : null };
}

Deno.test('local database enforces concurrent claims, retries, ownership, and stale-worker fencing', async () => {
  assert(apiUrl && serviceKey && anonKey, 'local Supabase API environment is required');
  const suffix = crypto.randomUUID();
  const ownerId = await createUser('gateway-owner-' + suffix + '@example.invalid');
  const otherId = await createUser('gateway-other-' + suffix + '@example.invalid');
  let ownerConversation = '';
  let ownerIndependentConversation = '';
  let otherConversation = '';

  try {
    ownerConversation = await createConversation(ownerId);
    ownerIndependentConversation = await createConversation(ownerId);
    otherConversation = await createConversation(otherId);

    const firstMessage = await createMessage(ownerId, ownerConversation, 'first');
    const secondMessage = await createMessage(ownerId, ownerConversation, 'second');
    const retryMessage = await createMessage(ownerId, ownerConversation, 'retry me');
    const independentMessage = await createMessage(ownerId, ownerIndependentConversation, 'independent');
    const otherMessage = await createMessage(otherId, otherConversation, 'other user');

    const unauthorized = await fetch(apiUrl + '/rest/v1/rpc/claim_ai_chat_generation', {
      method: 'POST',
      headers: headers(anonKey),
      body: JSON.stringify({ p_user_id: ownerId, p_conversation_id: ownerConversation, p_message_id: firstMessage }),
    });
    assert(!unauthorized.ok, 'anon role must not call privileged claim RPC');

    const crossUser = await claim(ownerId, otherConversation, otherMessage);
    equal(crossUser.status, 'not_found', 'cross-user ownership must be rejected');

    // Race two independent HTTP sessions against the same message claim.
    const concurrent = await Promise.all([
      claim(ownerId, ownerConversation, firstMessage),
      claim(ownerId, ownerConversation, firstMessage),
    ]);
    equal(concurrent.filter((item) => item.status === 'claimed').length, 1, 'exactly one simultaneous claim wins');
    equal(concurrent.filter((item) => item.status === 'in_progress').length, 1, 'the duplicate simultaneous claim is in progress');
    const firstClaim = concurrent.find((item) => item.status === 'claimed')!;
    equal((await claim(ownerId, ownerConversation, firstMessage)).status, 'in_progress', 'duplicate sequential claim stays in progress');
    const differentMessageRace = await Promise.all([
      claim(ownerId, ownerConversation, secondMessage),
      claim(ownerId, ownerConversation, secondMessage),
    ]);
    assert(differentMessageRace.every((item) => item.status === 'in_progress'), 'different messages cannot race in one conversation');

    const [independentClaim] = await Promise.all([
      claim(ownerId, ownerIndependentConversation, independentMessage),
      claim(otherId, otherConversation, otherMessage),
    ]);
    equal(independentClaim.status, 'claimed', 'independent conversations can claim concurrently');
    await rpc('fail_ai_chat_generation', {
      p_user_id: ownerId, p_message_id: independentMessage, p_lease_token: independentClaim.lease_token,
    });

    const completed = await rpc('complete_ai_chat_generation', {
      p_user_id: ownerId, p_message_id: firstMessage, p_lease_token: firstClaim.lease_token, p_answer: 'first reply',
    });
    assert(completed.response.ok && typeof completed.data === 'string', 'first generation should complete');
    const replay = await claim(ownerId, ownerConversation, firstMessage);
    equal(replay.status, 'completed', 'completed duplicate returns saved state');
    equal(replay.assistant_message_id, completed.data, 'completed replay returns the same assistant row');

    // An explicit failure releases its claim so the same message ID can retry.
    const failed = await claim(ownerId, ownerConversation, retryMessage);
    equal(failed.status, 'claimed', 'retry request initially claims');
    const released = await rpc('fail_ai_chat_generation', {
      p_user_id: ownerId, p_message_id: retryMessage, p_lease_token: failed.lease_token,
    });
    equal(released.data, true, 'current lease can be failed');
    const retried = await claim(ownerId, ownerConversation, retryMessage);
    equal(retried.status, 'claimed', 'same message can retry after definite failure');
    assert(retried.lease_token !== failed.lease_token, 'retry rotates claim token');
    const retryReleased = await rpc('fail_ai_chat_generation', {
      p_user_id: ownerId, p_message_id: retryMessage, p_lease_token: retried.lease_token,
    });
    equal(retryReleased.data, true, 'retried request can be cleaned up for the next lifecycle test');

    // Ambiguous provider outcomes become terminal until a user explicitly
    // chooses a retry. Concurrent explicit retries still yield one new claim.
    const expiringClaim = await claim(ownerId, ownerConversation, secondMessage);
    equal(expiringClaim.status, 'claimed', 'next serialized message claims after its predecessor completes');
    const ambiguousResponse = parseGeminiResponse(200, '{"candidates":[');
    equal(ambiguousResponse.kind, 'ambiguous', 'malformed provider response has unknown outcome');
    if (ambiguousResponse.kind === 'ambiguous') {
      equal(ambiguousResponse.claimAction, 'mark_unknown', 'unknown response must become terminal');
    }
    const markedUnknown = await rpc('mark_ai_chat_generation_unknown', {
      p_user_id: ownerId, p_message_id: secondMessage, p_lease_token: expiringClaim.lease_token,
    });
    equal(markedUnknown.data, true, 'current lease can be marked unknown after ambiguous provider response');
    equal((await claim(ownerId, ownerConversation, secondMessage)).status, 'outcome_unknown', 'ordinary replay never starts another generation');
    const retryRace = await Promise.all([
      rpc('retry_unknown_ai_chat_generation', {
        p_user_id: ownerId, p_conversation_id: ownerConversation, p_message_id: secondMessage,
      }),
      rpc('retry_unknown_ai_chat_generation', {
        p_user_id: ownerId, p_conversation_id: ownerConversation, p_message_id: secondMessage,
      }),
    ]);
    const retryClaims = retryRace.map((item) => item.data);
    equal(retryClaims.filter((item) => item?.status === 'claimed').length, 1, 'only one explicit retry can claim');
    equal(retryClaims.filter((item) => item?.status === 'in_progress').length, 1, 'concurrent explicit retry is fenced');
    const replacement = retryClaims.find((item) => item?.status === 'claimed')!;
    assert(replacement.lease_token !== expiringClaim.lease_token, 'explicit retry rotates lease token');
    const staleCompletion = await rpc('complete_ai_chat_generation', {
      p_user_id: ownerId, p_message_id: secondMessage, p_lease_token: expiringClaim.lease_token, p_answer: 'stale',
    });
    assert(!staleCompletion.response.ok, 'old ambiguous attempt cannot persist over replacement');
    const staleFailure = await rpc('fail_ai_chat_generation', {
      p_user_id: ownerId, p_message_id: secondMessage, p_lease_token: expiringClaim.lease_token,
    });
    equal(staleFailure.data, false, 'old ambiguous attempt cannot release replacement lease');

    const finalized = await rpc('complete_ai_chat_generation', {
      p_user_id: ownerId, p_message_id: secondMessage, p_lease_token: replacement.lease_token, p_answer: 'second reply',
    });
    assert(finalized.response.ok && typeof finalized.data === 'string', 'replacement lease completes');
    const duplicateComplete = await rpc('complete_ai_chat_generation', {
      p_user_id: ownerId, p_message_id: secondMessage, p_lease_token: replacement.lease_token, p_answer: 'duplicate',
    });
    equal(duplicateComplete.data, finalized.data, 'completion retry returns the original assistant id');

    const countResponse = await fetch(
      apiUrl + '/rest/v1/messages?conversation_id=eq.' + ownerConversation + '&role=eq.assistant&select=id',
      { headers: headers() },
    );
    const assistantRows = await requireJson<Array<{ id: string }>>(countResponse, 'count assistant messages');
    equal(assistantRows.length, 2, 'there is exactly one assistant row for each completed request');
  } finally {
    if (ownerConversation) await fetch(apiUrl + '/rest/v1/conversations?id=eq.' + ownerConversation, { method: 'DELETE', headers: headers() });
    if (ownerIndependentConversation) await fetch(apiUrl + '/rest/v1/conversations?id=eq.' + ownerIndependentConversation, { method: 'DELETE', headers: headers() });
    if (otherConversation) await fetch(apiUrl + '/rest/v1/conversations?id=eq.' + otherConversation, { method: 'DELETE', headers: headers() });
    await fetch(apiUrl + '/auth/v1/admin/users/' + ownerId, { method: 'DELETE', headers: headers() });
    await fetch(apiUrl + '/auth/v1/admin/users/' + otherId, { method: 'DELETE', headers: headers() });
  }
});

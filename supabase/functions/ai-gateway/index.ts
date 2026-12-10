import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Vary': 'Origin',
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const MODEL = Deno.env.get('GEMINI_MODEL') || 'gemini-3.8-flash';
const MAX_OUTPUT_TOKENS = 1024;

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const geminiKey = Deno.env.get('GEMINI_API_KEY');
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !geminiKey) {
    console.error('AI gateway environment is incomplete.');
    return json({ error: 'AI service is not configured yet.' }, 503);
  }

  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json({ error: 'Please sign in again.' }, 401);
  const token = authorization.slice(7).trim();
  if (!token) return json({ error: 'Please sign in again.' }, 401);

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await authClient.auth.getUser(token);
  if (authError || !authData.user) return json({ error: 'Your session is invalid. Please sign in again.' }, 401);
  const userId = authData.user.id;

  let payload: { conversation_id?: unknown; message_id?: unknown };
  try {
    payload = await request.json();
  } catch {
    return json({ error: 'Invalid request body.' }, 400);
  }
  const conversationId = typeof payload.conversation_id === 'string' ? payload.conversation_id : '';
  const messageId = typeof payload.message_id === 'string' ? payload.message_id : '';
  if (!/^[0-9a-f-]{36}$/i.test(conversationId) || !/^[0-9a-f-]{36}$/i.test(messageId)) {
    return json({ error: 'A valid conversation and message are required.' }, 400);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: conversation, error: conversationError } = await admin
    .from('conversations')
    .select('id, user_id, category')
    .eq('id', conversationId)
    .eq('user_id', userId)
    .maybeSingle();
  if (conversationError || !conversation) return json({ error: 'Conversation not found.' }, 404);

  const { data: userMessage, error: messageError } = await admin
    .from('messages')
    .select('id, content, role')
    .eq('id', messageId)
    .eq('conversation_id', conversationId)
    .eq('user_id', userId)
    .eq('role', 'user')
    .maybeSingle();
  if (messageError || !userMessage) return json({ error: 'Message not found.' }, 404);
  if (userMessage.content.length > 12000) return json({ error: 'Please keep each message under 12,000 characters.' }, 413);

  const [minuteAllowed, dayAllowed] = await Promise.all([
    admin.rpc('consume_ai_rate_limit', { p_user_id: userId, p_window_key: 'minute', p_window_seconds: 60, p_limit: 10 }),
    admin.rpc('consume_ai_rate_limit', { p_user_id: userId, p_window_key: 'day', p_window_seconds: 86400, p_limit: 100 }),
  ]);
  if (minuteAllowed.error || dayAllowed.error) {
    console.error('Rate-limit check failed:', minuteAllowed.error?.message || dayAllowed.error?.message);
    return json({ error: 'AI usage protection is temporarily unavailable. Please try again later.' }, 503);
  }
  if (!minuteAllowed.data || !dayAllowed.data) {
    await admin.from('ai_usage_logs').insert({
      user_id: userId, task: 'chat', provider: 'google', model: MODEL, status: 'rate_limited',
    });
    return json({ error: 'You have reached the chat usage limit. Please try again later.' }, 429);
  }

  const { data: history, error: historyError } = await admin
    .from('messages')
    .select('role, content')
    .eq('conversation_id', conversationId)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(16);
  if (historyError || !history) return json({ error: 'Could not load conversation history.' }, 500);

  const contents = [...history].reverse().map((item) => ({
    role: item.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: item.content.slice(0, 12000) }],
  }));
  const startedAt = Date.now();

  try {
    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
        signal: AbortSignal.timeout(30000),
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: 'You are Lumin-1.2, a helpful study assistant. Explain concepts clearly, be accurate, and adapt to the student’s language. If the student writes in Bangla or Banglish, respond naturally in Bangla. Do not invent facts; acknowledge uncertainty when needed.',
            }],
          },
          contents,
          generationConfig: { temperature: 0.7, maxOutputTokens: MAX_OUTPUT_TOKENS },
        }),
      },
    );
    const result = await geminiResponse.json().catch(() => ({}));
    if (!geminiResponse.ok) {
      const providerMessage = typeof result?.error?.message === 'string' ? result.error.message : 'The AI provider could not complete the request.';
      await admin.from('ai_usage_logs').insert({
        user_id: userId, task: 'chat', provider: 'google', model: MODEL,
        status: 'provider_error', duration_ms: Date.now() - startedAt,
      });
      console.error('Gemini request failed:', geminiResponse.status, providerMessage);
      return json({ error: geminiResponse.status === 429 ? 'The free AI quota is temporarily exhausted. Please try again later.' : 'The AI service could not answer right now. Your message is saved; please try again shortly.' }, geminiResponse.status === 429 ? 429 : 502);
    }

    const answer = result?.candidates?.[0]?.content?.parts
      ?.map((part: { text?: string }) => typeof part.text === 'string' ? part.text : '')
      .join('')
      .trim();
    if (!answer) {
      await admin.from('ai_usage_logs').insert({
        user_id: userId, task: 'chat', provider: 'google', model: MODEL,
        status: 'empty_response', duration_ms: Date.now() - startedAt,
      });
      return json({ error: 'The AI returned an empty response. Please try again.' }, 502);
    }

    const { data: assistantMessage, error: saveError } = await admin
      .from('messages')
      .insert({ user_id: userId, conversation_id: conversationId, role: 'assistant', content: answer.slice(0, 100000) })
      .select('id, conversation_id, role, content, created_at')
      .single();
    if (saveError || !assistantMessage) {
      console.error('Could not persist assistant response:', saveError?.message);
      return json({ error: 'The answer was generated but could not be saved. Please retry.' }, 500);
    }

    await admin.from('conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversationId).eq('user_id', userId);
    await admin.from('ai_usage_logs').insert({
      user_id: userId,
      task: 'chat',
      provider: 'google',
      model: MODEL,
      status: 'success',
      input_tokens: Number.isInteger(result?.usageMetadata?.promptTokenCount) ? result.usageMetadata.promptTokenCount : null,
      output_tokens: Number.isInteger(result?.usageMetadata?.candidatesTokenCount) ? result.usageMetadata.candidatesTokenCount : null,
      duration_ms: Date.now() - startedAt,
    });

    return json({ message: assistantMessage });
  } catch (error) {
    console.error('AI gateway error:', error instanceof Error ? error.message : 'Unknown error');
    await admin.from('ai_usage_logs').insert({
      user_id: userId, task: 'chat', provider: 'google', model: MODEL,
      status: 'request_error', duration_ms: Date.now() - startedAt,
    });
    return json({ error: 'The AI service timed out or is temporarily unavailable. Your message is saved; please try again.' }, 502);
  }
});

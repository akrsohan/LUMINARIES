import { assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { buildWikipediaSearchQuery, isBangladeshPresidentQuestion, classifyGeminiFailure, classifyGeminiTransportFailure, extractGeminiAnswer, GEMINI_REQUEST_TIMEOUT_MS, parseGeminiResponse, parseGeminiStreamResponse, shouldUseLiveLookup } from './provider.ts';
import { createTimeoutFetch, insertUsageSafely, readBearerToken } from './gateway_utils.ts';
import { DEFAULT_RETRY_AFTER_SECONDS, MAX_RETRY_AFTER_SECONDS, remainingCooldownSeconds, retryAfterSecondsFromResponse } from '../../../src/lib/retryCooldown.ts';

Deno.test('Gemini 429 maps to rate limit without claiming Free Tier exhaustion', () => {
  const result = classifyGeminiFailure(429, { error: { status: 'RATE_LIMIT_EXCEEDED' } });
  assertEquals(result.category, 'rate_limit');
  assertEquals(result.httpStatus, 429);
  assertEquals(result.claimAction, 'release');
  assertStringIncludes(result.message, 'too quickly');
});

Deno.test('Gemini quota exhaustion is distinct from request rate limits', () => {
  const result = classifyGeminiFailure(429, { error: { status: 'RESOURCE_EXHAUSTED', message: 'private provider detail' } });
  assertEquals(result.category, 'quota');
  assertEquals(result.httpStatus, 429);
  assertEquals(result.claimAction, 'release');
  assertEquals(result.message.includes('private provider detail'), false);
});

Deno.test('Gemini authentication and missing model failures release definite failures', () => {
  assertEquals(classifyGeminiFailure(403, {}).category, 'authentication');
  assertEquals(classifyGeminiFailure(403, {}).claimAction, 'release');
  assertEquals(classifyGeminiFailure(404, {}).category, 'model_unavailable');
  assertEquals(classifyGeminiFailure(404, {}).claimAction, 'release');
});

Deno.test('Gemini server errors retain claims because the provider outcome may be ambiguous', () => {
  const result = classifyGeminiFailure(503, {});
  assertEquals(result.category, 'temporary');
  assertEquals(result.httpStatus, 502);
  assertEquals(result.claimAction, 'mark_unknown');
});

Deno.test('valid Gemini success response is parsed with its answer', () => {
  const outcome = parseGeminiResponse(200, JSON.stringify({
    candidates: [{ content: { parts: [{ text: 'Generated reply' }] } }],
    usageMetadata: { promptTokenCount: 4, candidatesTokenCount: 2 },
  }));
  assertEquals(outcome.kind, 'success');
  if (outcome.kind === 'success') assertEquals(outcome.answer, 'Generated reply');
});

Deno.test('valid Gemini error response remains a confirmed provider failure', () => {
  const outcome = parseGeminiResponse(429, JSON.stringify({
    error: { code: 429, status: 'RATE_LIMIT_EXCEEDED', message: 'Slow down' },
  }));
  assertEquals(outcome.kind, 'failure');
  if (outcome.kind === 'failure') {
    assertEquals(outcome.failure.category, 'rate_limit');
    assertEquals(outcome.failure.claimAction, 'release');
  }
});

Deno.test('malformed Gemini JSON is ambiguous and marks outcome unknown', () => {
  const outcome = parseGeminiResponse(400, '{"error":{"status":"INVALID_ARGUMENT"');
  assertEquals(outcome.kind, 'ambiguous');
  if (outcome.kind === 'ambiguous') assertEquals(outcome.claimAction, 'mark_unknown');
});

Deno.test('empty and truncated Gemini responses mark outcome unknown', () => {
  for (const rawBody of ['', '   ', '{"candidates":[{"content":', JSON.stringify({ unexpected: true })]) {
    const outcome = parseGeminiResponse(200, rawBody);
    assertEquals(outcome.kind, 'ambiguous');
    if (outcome.kind === 'ambiguous') assertEquals(outcome.claimAction, 'mark_unknown');
  }
});

Deno.test('Gemini transport timeout marks outcome unknown and uses a timeout below Supabase request idle limit', () => {
  assertEquals(GEMINI_REQUEST_TIMEOUT_MS, 120_000);
  assertEquals(GEMINI_REQUEST_TIMEOUT_MS < 150_000, true);
  assertEquals(GEMINI_REQUEST_TIMEOUT_MS < 150_000, true);
  const result = classifyGeminiTransportFailure();
  assertEquals(result.category, 'temporary');
  assertEquals(result.httpStatus, 502);
  assertEquals(result.claimAction, 'mark_unknown');
  assertStringIncludes(result.message, 'outcome is unknown');
});

Deno.test('Gemini response extraction rejects empty and malformed payloads', () => {
  assertEquals(extractGeminiAnswer({}), null);
  assertEquals(extractGeminiAnswer({ candidates: [{ content: { parts: [{ text: '  ' }] } }] }), null);
  assertEquals(extractGeminiAnswer({ candidates: [{ content: { parts: [{ text: 'Hello' }, { text: ' world' }] } }] }), 'Hello world');
});

Deno.test('authorization parser rejects missing and malformed bearer headers', () => {
  assertEquals(readBearerToken(null), null);
  assertEquals(readBearerToken(''), null);
  assertEquals(readBearerToken('Basic abc'), null);
  assertEquals(readBearerToken('Bearer'), null);
  assertEquals(readBearerToken('Bearer one two'), null);
  assertEquals(readBearerToken('bEaReR valid-token'), 'valid-token');
});

Deno.test('usage logging returned errors are recorded without exposing message details', async () => {
  const events: Array<[string, string]> = [];
  await insertUsageSafely(
    async () => ({ error: { code: '42501' } }),
    (event, code) => events.push([event, code]),
  );
  assertEquals(events, [['ai_usage_log_failed', '42501']]);
});

Deno.test('usage logging rejected network requests are recorded safely', async () => {
  const events: Array<[string, string]> = [];
  await insertUsageSafely(
    async () => { throw new Error('sensitive provider body and secret'); },
    (event, code) => events.push([event, code]),
  );
  assertEquals(events, [['ai_usage_log_failed', 'network_error']]);
  assertEquals(JSON.stringify(events).includes('sensitive'), false);
});

Deno.test('database fetch timeout aborts a stalled request', async () => {
  const stalledFetch: typeof fetch = (_input, init) => new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true });
  });
  const timedFetch = createTimeoutFetch(stalledFetch, 5);
  let aborted = false;
  try {
    await timedFetch('https://database.invalid/');
  } catch {
    aborted = true;
  }
  assertEquals(aborted, true);
});

Deno.test('429 cooldown reads the gateway value and falls back to Retry-After', () => {
  assertEquals(retryAfterSecondsFromResponse(409, 17, '22'), 17);
  assertEquals(retryAfterSecondsFromResponse(409, null, '22'), 22);
  assertEquals(retryAfterSecondsFromResponse(502, 17, '22'), null);
});

Deno.test('missing, invalid, zero, and excessive retry values are handled safely', () => {
  assertEquals(retryAfterSecondsFromResponse(409, undefined, null), DEFAULT_RETRY_AFTER_SECONDS);
  assertEquals(retryAfterSecondsFromResponse(409, 0, '0'), DEFAULT_RETRY_AFTER_SECONDS);
  assertEquals(retryAfterSecondsFromResponse(409, -2, 'bad'), DEFAULT_RETRY_AFTER_SECONDS);
  assertEquals(retryAfterSecondsFromResponse(409, MAX_RETRY_AFTER_SECONDS + 90, null), MAX_RETRY_AFTER_SECONDS);
});

Deno.test('chat retry countdown rounds up and stops at zero', () => {
  assertEquals(remainingCooldownSeconds(10_001, 1_000), 10);
  assertEquals(remainingCooldownSeconds(999, 1_000), 0);
});


Deno.test('Gemini SSE stream aggregates text chunks and usage metadata', () => {
  const raw = [
    'data: {"candidates":[{"content":{"parts":[{"text":"Bangladesh "}]}}]}',
    '',
    'data: {"candidates":[{"content":{"parts":[{"text":"capital is Dhaka."}]}}],"usageMetadata":{"promptTokenCount":5,"candidatesTokenCount":4}}',
    '',
    'data: [DONE]',
  ].join('\n');
  const result = parseGeminiStreamResponse(200, raw);
  assertEquals(result.kind, 'success');
  if (result.kind === 'success') {
    assertEquals(result.answer, 'Bangladesh capital is Dhaka.');
    assertEquals(result.body.usageMetadata, { promptTokenCount: 5, candidatesTokenCount: 4 });
  }
});

Deno.test('Gemini SSE malformed or empty stream is ambiguous', () => {
  assertEquals(parseGeminiStreamResponse(200, '').kind, 'ambiguous');
  assertEquals(parseGeminiStreamResponse(200, 'data: {bad json').kind, 'ambiguous');
});

Deno.test('live lookup routing detects current public facts but skips evergreen prompts', () => {
  assertEquals(shouldUseLiveLookup('bd er president er nam ki?'), true);
  assertEquals(shouldUseLiveLookup('present president er nam ki?', 'bd er president er nam ki?'), true);
  assertEquals(shouldUseLiveLookup('present president er nam ki?'), true);
  assertEquals(isBangladeshPresidentQuestion('present president er nam ki?', 'bd er president er nam ki?'), true);
  assertEquals(isBangladeshPresidentQuestion('Who is the president of the United States?'), false);
  assertEquals(shouldUseLiveLookup('Who is the current prime minister of Bangladesh?'), true);
  assertEquals(shouldUseLiveLookup('Explain Newton’s second law.'), false);
  assertEquals(shouldUseLiveLookup('Solve 2x + 5 = 9'), false);
});

Deno.test('Wikipedia query normalization resolves Bangladesh office-holder questions', () => {
  assertEquals(buildWikipediaSearchQuery('bd er president er nam ki?'), 'Bangladesh President incumbent current office holder latest 2026');
  assertEquals(buildWikipediaSearchQuery('বাংলাদেশের বর্তমান প্রধানমন্ত্রী কে?'), 'Bangladesh Prime Minister incumbent current office holder latest 2026');
  assertEquals(buildWikipediaSearchQuery('present president er nam ki?', 'bd er president er nam ki?'), 'Bangladesh President incumbent current office holder latest 2026');
  assertEquals(buildWikipediaSearchQuery('latest update on a science discovery'), 'latest update on a science discovery');
});

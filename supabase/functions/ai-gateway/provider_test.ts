import { assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { classifyGeminiFailure, extractGeminiAnswer } from './provider.ts';
import { readBearerToken } from './gateway_utils.ts';

Deno.test('Gemini 429 maps to rate limit without claiming Free Tier exhaustion', () => {
  const result = classifyGeminiFailure(429, { error: { status: 'RATE_LIMIT_EXCEEDED' } });
  assertEquals(result.category, 'rate_limit');
  assertEquals(result.httpStatus, 429);
  assertStringIncludes(result.message, 'too quickly');
});

Deno.test('Gemini quota exhaustion is distinct from request rate limits', () => {
  const result = classifyGeminiFailure(429, { error: { status: 'RESOURCE_EXHAUSTED', message: 'private provider detail' } });
  assertEquals(result.category, 'quota');
  assertEquals(result.httpStatus, 429);
  assertEquals(result.message.includes('private provider detail'), false);
});

Deno.test('Gemini authentication, missing model, and temporary errors are safe', () => {
  assertEquals(classifyGeminiFailure(403, {}).category, 'authentication');
  assertEquals(classifyGeminiFailure(404, {}).category, 'model_unavailable');
  assertEquals(classifyGeminiFailure(503, {}).category, 'temporary');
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

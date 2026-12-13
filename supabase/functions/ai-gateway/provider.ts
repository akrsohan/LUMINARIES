export const GEMINI_REQUEST_TIMEOUT_MS = 120_000;

const LIVE_LOOKUP_PATTERNS = [
  /\b(current|currently|today|tonight|right now|latest|most recent|as of now|this week|this month)\b/i,
  /\b(who is|who's|what is the name of|who currently|current status|latest update)\b/i,
  /\b(president|prime minister|chief minister|chief justice|head of state|cabinet|election result|ceo)\b/i,
  /(বর্তমানে|এখন|আজকে|আজ|সর্বশেষ|সাম্প্রতিক|কে আছেন|কে আছে|নাম কী|নাম কি|রাষ্ট্রপতি|প্রধানমন্ত্রী|প্রধান বিচারপতি)/,
];

export function shouldUseLiveLookup(question: string, conversationContext = ''): boolean {
  const text = `${question} ${conversationContext}`.trim();
  if (!text) return false;
  return LIVE_LOOKUP_PATTERNS.some((pattern) => pattern.test(text));
}

export function isBangladeshPresidentQuestion(question: string, conversationContext = ''): boolean {
  const text = `${question} ${conversationContext}`.normalize('NFKC');
  return /(\\bbd\\b|bangladesh|বাংলাদেশ)/i.test(text)
    && /(president|রাষ্ট্রপতি)/i.test(text);
}

export function buildWikipediaSearchQuery(question: string, conversationContext = ''): string {
  const text = question.normalize('NFKC').replace(/\s+/g, ' ').trim().slice(0, 240);
  const context = conversationContext.normalize('NFKC').replace(/\s+/g, ' ').trim().slice(-2400);
  const combined = `${text} ${context}`;
  if (/(\bbd\b|bangladesh|বাংলাদেশ)/i.test(combined) && /(president|রাষ্ট্রপতি)/i.test(combined)) {
    return 'Bangladesh President incumbent current office holder latest 2026';
  }
  if (/(\bbd\b|bangladesh|বাংলাদেশ)/i.test(combined) && /(prime minister|প্রধানমন্ত্রী)/i.test(combined)) {
    return 'Bangladesh Prime Minister incumbent current office holder latest 2026';
  }
  return text;
}

export type GeminiFailure = {
  category: 'rate_limit' | 'quota' | 'authentication' | 'model_unavailable' | 'temporary' | 'rejected';
  httpStatus: number;
  claimAction: 'release' | 'mark_unknown';
  message: string;
};

function providerSignals(body: unknown): string {
  try {
    return JSON.stringify(body).slice(0, 12_000).toLowerCase();
  } catch {
    return '';
  }
}

export function classifyGeminiFailure(status: number, body: unknown): GeminiFailure {
  const signals = providerSignals(body);

  if (status === 401 || status === 403) {
    return {
      category: 'authentication', httpStatus: 503, claimAction: 'release',
      message: 'The AI service is not configured correctly. Please try again later.',
    };
  }
  if (status === 404) {
    return {
      category: 'model_unavailable', httpStatus: 503, claimAction: 'release',
      message: 'The configured AI model is unavailable. Please try again later.',
    };
  }
  if (status === 429) {
    if (/quota|resource_exhausted|daily_limit|per_day/.test(signals)) {
      return {
        category: 'quota', httpStatus: 429, claimAction: 'release',
        message: 'The AI project has reached its current provider quota. Please try again later.',
      };
    }
    return {
      category: 'rate_limit', httpStatus: 429, claimAction: 'release',
      message: 'The AI provider is receiving requests too quickly. Please try again in a moment.',
    };
  }
  if (status >= 500) {
    return {
      category: 'temporary', httpStatus: 502, claimAction: 'mark_unknown',
      message: 'The AI provider returned a temporary error. Its outcome may be unknown; retry to check this saved request.',
    };
  }
  return {
    category: 'rejected', httpStatus: 502, claimAction: 'release',
    message: 'The AI service could not process this request. Your message is saved; please try again.',
  };
}

export function classifyGeminiTransportFailure(): GeminiFailure {
  return {
    category: 'temporary',
    httpStatus: 502,
    claimAction: 'mark_unknown',
    message: 'The provider request timed out and its outcome is unknown. Retry this saved message to check its status.',
  };
}

export type GeminiResponseOutcome =
  | { kind: 'success'; body: Record<string, unknown>; answer: string }
  | { kind: 'failure'; body: Record<string, unknown>; failure: GeminiFailure }
  | { kind: 'ambiguous'; claimAction: 'mark_unknown'; message: string };

const AMBIGUOUS_RESPONSE_MESSAGE =
  'The AI provider returned an unreadable response, so its outcome is unknown. Retry this saved message to check its status.';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function parseGeminiResponse(status: number, rawBody: string): GeminiResponseOutcome {
  let parsed: unknown;
  try {
    if (!rawBody.trim()) throw new SyntaxError('empty provider body');
    parsed = JSON.parse(rawBody);
  } catch {
    return { kind: 'ambiguous', claimAction: 'mark_unknown', message: AMBIGUOUS_RESPONSE_MESSAGE };
  }

  if (!isRecord(parsed)) {
    return { kind: 'ambiguous', claimAction: 'mark_unknown', message: AMBIGUOUS_RESPONSE_MESSAGE };
  }

  if (status >= 200 && status < 300) {
    const answer = extractGeminiAnswer(parsed);
    return answer
      ? { kind: 'success', body: parsed, answer }
      : { kind: 'ambiguous', claimAction: 'mark_unknown', message: AMBIGUOUS_RESPONSE_MESSAGE };
  }

  const providerError = parsed.error;
  if (
    !isRecord(providerError)
    || typeof providerError.message !== 'string'
    || typeof providerError.status !== 'string'
  ) {
    return { kind: 'ambiguous', claimAction: 'mark_unknown', message: AMBIGUOUS_RESPONSE_MESSAGE };
  }

  return { kind: 'failure', body: parsed, failure: classifyGeminiFailure(status, parsed) };
}

export function extractGeminiAnswer(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const candidates = (body as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates)) return null;
  const content = candidates[0]?.content;
  if (!content || typeof content !== 'object' || !Array.isArray(content.parts)) return null;
  const answer = content.parts
    .map((part: { text?: unknown }) => part && typeof part.text === 'string' ? part.text : '')
    .join('')
    .trim();
  return answer || null;
}

export function parseGeminiStreamResponse(status: number, rawBody: string): GeminiResponseOutcome {
  if (status < 200 || status >= 300) return parseGeminiResponse(status, rawBody);
  const textParts: string[] = [];
  let usageMetadata: unknown;
  let sawEvent = false;
  try {
    for (const line of rawBody.split(/\r?\n/)) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      const event: unknown = JSON.parse(data);
      if (!isRecord(event)) continue;
      sawEvent = true;
      if (isRecord(event.error)) return parseGeminiResponse(status, JSON.stringify(event));
      const candidates = event.candidates;
      if (Array.isArray(candidates)) {
        const first = candidates[0];
        if (isRecord(first) && isRecord(first.content) && Array.isArray(first.content.parts)) {
          for (const part of first.content.parts) {
            if (isRecord(part) && typeof part.text === 'string') textParts.push(part.text);
          }
        }
      }
      if (event.usageMetadata !== undefined) usageMetadata = event.usageMetadata;
    }
  } catch {
    return { kind: 'ambiguous', claimAction: 'mark_unknown', message: AMBIGUOUS_RESPONSE_MESSAGE };
  }
  if (!sawEvent || !textParts.join('').trim()) {
    return { kind: 'ambiguous', claimAction: 'mark_unknown', message: AMBIGUOUS_RESPONSE_MESSAGE };
  }
  return parseGeminiResponse(200, JSON.stringify({
    candidates: [{ content: { parts: [{ text: textParts.join('') }] } }],
    ...(usageMetadata === undefined ? {} : { usageMetadata }),
  }));
}

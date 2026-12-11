export const DEFAULT_RETRY_AFTER_SECONDS = 30;
export const MAX_RETRY_AFTER_SECONDS = 8 * 60;

function parsePositiveSeconds(value: unknown): number | null {
  const numeric = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim() !== ''
    ? Number(value)
    : Number.NaN;
  if (!Number.isFinite(numeric) || numeric <= 0) return null;
  return Math.min(MAX_RETRY_AFTER_SECONDS, Math.max(1, Math.ceil(numeric)));
}

export function retryAfterSecondsFromResponse(
  status: number,
  bodyValue: unknown,
  headerValue: string | null,
): number | null {
  if (status !== 409) return null;
  return parsePositiveSeconds(bodyValue)
    ?? parsePositiveSeconds(headerValue)
    ?? DEFAULT_RETRY_AFTER_SECONDS;
}

export function remainingCooldownSeconds(retryAt: number, now = Date.now()): number {
  if (!Number.isFinite(retryAt)) return 0;
  return Math.max(0, Math.ceil((retryAt - now) / 1000));
}

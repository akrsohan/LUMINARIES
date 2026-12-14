export const DEFAULT_RETRY_AFTER_SECONDS = 30;
export const MAX_RETRY_AFTER_SECONDS = 3 * 60;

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

export function isUnknownGenerationOutcome(status: number, code: unknown): boolean {
  return (status === 409 || status === 502 || status === 503) && code === 'generation_outcome_unknown';
}

export function remainingCooldownSeconds(retryAt: number, now = Date.now()): number {
  if (!Number.isFinite(retryAt)) return 0;
  return Math.max(0, Math.ceil((retryAt - now) / 1000));
}

export type CooldownEntry = {
  retryAt: number;
};

export type CooldownTimerScheduler = {
  setInterval: (callback: () => void, ms: number) => ReturnType<typeof globalThis.setInterval>;
  clearInterval: (id: ReturnType<typeof globalThis.setInterval>) => void;
  now: () => number;
};

const defaultScheduler: CooldownTimerScheduler = {
  setInterval: (callback, ms) => globalThis.setInterval(callback, ms),
  clearInterval: (id) => globalThis.clearInterval(id),
  now: () => Date.now(),
};

export function hasActiveCooldown(
  retryRequests: Record<string, CooldownEntry>,
  now = Date.now(),
): boolean {
  return Object.values(retryRequests).some((retry) => remainingCooldownSeconds(retry.retryAt, now) > 0);
}

export function startCooldownTimer(
  retryRequests: Record<string, CooldownEntry>,
  onTick: (now: number) => void,
  scheduler: CooldownTimerScheduler = defaultScheduler,
  intervalMs = 1000,
): (() => void) | undefined {
  const initialNow = scheduler.now();
  if (!hasActiveCooldown(retryRequests, initialNow)) {
    if (Object.values(retryRequests).some((retry) => Number.isFinite(retry.retryAt) && retry.retryAt > 0)) {
      onTick(initialNow);
    }
    return undefined;
  }

  onTick(initialNow);

  let timerId: ReturnType<typeof globalThis.setInterval> | null = null;
  let stopped = false;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (timerId !== null) {
      scheduler.clearInterval(timerId);
      timerId = null;
    }
  };

  const createdId = scheduler.setInterval(() => {
    if (stopped) return;
    const tickNow = scheduler.now();
    onTick(tickNow);
    if (!hasActiveCooldown(retryRequests, tickNow)) {
      stop();
    }
  }, intervalMs);

  if (stopped) {
    scheduler.clearInterval(createdId);
  } else {
    timerId = createdId;
  }

  return stop;
}

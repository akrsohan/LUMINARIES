export function readBearerToken(header: string | null): string | null {
  if (!header) return null;
  const parts = header.trim().split(/\s+/);
  if (parts.length !== 2 || !/^bearer$/i.test(parts[0]) || !parts[1]) return null;
  return parts[1];
}

export function createTimeoutFetch(baseFetch: typeof fetch, timeoutMs: number): typeof fetch {
  return (input: RequestInfo | URL, init?: RequestInit) => {
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal
      ? AbortSignal.any([init.signal, timeoutSignal])
      : timeoutSignal;
    return baseFetch(input, { ...init, signal });
  };
}

export async function insertUsageSafely(
  insert: () => PromiseLike<{ error: { code?: string } | null }>,
  report: (event: string, code: string) => void,
): Promise<void> {
  try {
    const { error } = await insert();
    if (error) {
      const code = typeof error.code === 'string' && /^[A-Z0-9_]{1,20}$/.test(error.code)
        ? error.code
        : 'database_error';
      report('ai_usage_log_failed', code);
    }
  } catch {
    report('ai_usage_log_failed', 'network_error');
  }
}

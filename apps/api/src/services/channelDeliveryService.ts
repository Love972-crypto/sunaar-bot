type FetchWithRetryOptions = {
  maxAttempts: number;
  retryDelayMs: number;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
};

export type FetchWithRetryResult = {
  response: Response;
  attempts: number;
};

export async function fetchWithBoundedRetry(
  input: string | URL,
  init: RequestInit,
  options: FetchWithRetryOptions
): Promise<FetchWithRetryResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  let lastError: unknown;

  for (let attempt = 1; attempt <= options.maxAttempts; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeoutMs);
    try {
      const response = await fetchImpl(input, { ...init, signal: controller.signal });
      if (!isRetryableStatus(response.status) || attempt === options.maxAttempts) {
        return { response, attempts: attempt };
      }
      await response.body?.cancel().catch(() => undefined);
    } catch (error) {
      lastError = error;
      if (attempt === options.maxAttempts) throw error;
    } finally {
      clearTimeout(timeout);
    }

    if (options.retryDelayMs > 0) await delay(options.retryDelayMs);
  }

  throw lastError instanceof Error ? lastError : new Error('Cloud delivery failed without a response.');
}

function isRetryableStatus(status: number) {
  return status === 408 || status === 425 || status === 429 || status >= 500;
}

function delay(milliseconds: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
}

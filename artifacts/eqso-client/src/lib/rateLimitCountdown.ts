export interface RetryAfterResponse {
  headers: {
    get: (name: string) => string | null;
  };
}

export interface RetryAfterData {
  retryAfterSeconds?: unknown;
}

export function parseRetryAfterSeconds(
  res: RetryAfterResponse,
  data: RetryAfterData,
): number | null {
  if (
    typeof data.retryAfterSeconds === "number" &&
    Number.isFinite(data.retryAfterSeconds) &&
    data.retryAfterSeconds > 0
  ) {
    return Math.ceil(data.retryAfterSeconds);
  }

  const header = res.headers.get("Retry-After")?.trim();
  if (!header || !/^\d+$/.test(header)) return null;

  const seconds = Number(header);
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : null;
}

export function formatCountdown(totalSeconds: number): string {
  const seconds = Number.isFinite(totalSeconds)
    ? Math.max(0, Math.ceil(totalSeconds))
    : 0;
  if (seconds < 60) return `${seconds} s`;

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return remainingSeconds === 0
    ? `${minutes} min`
    : `${minutes} min ${remainingSeconds} s`;
}

import type { Request, Response, NextFunction, RequestHandler } from "express";
import { logger as defaultLogger } from "./logger";

export interface RateLimitLogger {
  warn: (obj: Record<string, unknown>, msg: string) => void;
}

export interface IpRateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  maxTrackedKeys?: number;
  message?: string;
  now?: () => number;
  keyGenerator?: (req: Request) => string;
  logger?: RateLimitLogger;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface IpRateLimiter {
  check: (key: string) => RateLimitCheckResult;
  middleware: RequestHandler;
  reset: () => void;
  size: () => number;
}

export interface FailureRateLimiterOptions {
  windowMs: number;
  maxFailures: number;
  maxTrackedKeys?: number;
  now?: () => number;
}

export interface FailureRateLimiter {
  isBlocked: (key: string) => RateLimitCheckResult;
  recordFailure: (key: string) => RateLimitCheckResult;
  clearKey: (key: string) => void;
  reset: () => void;
  size: () => number;
}

export function normalizeClientIp(raw: string | undefined | null): string {
  if (!raw) return "unknown";
  const trimmed = raw.trim();
  if (!trimmed) return "unknown";
  if (trimmed.startsWith("::ffff:")) {
    return trimmed.slice("::ffff:".length);
  }
  return trimmed;
}

export function extractClientIp(req: Request): string {
  return normalizeClientIp(req.ip || req.socket?.remoteAddress);
}

export function createIpRateLimiter(options: IpRateLimiterOptions): IpRateLimiter {
  const windowMs = Math.max(1000, options.windowMs);
  const maxRequests = Math.max(1, options.maxRequests);
  const maxTrackedKeys = Math.max(100, options.maxTrackedKeys ?? 10_000);
  const now = options.now ?? (() => Date.now());
  const keyGenerator = options.keyGenerator ?? extractClientIp;
  const log = options.logger ?? defaultLogger;
  const message =
    options.message ??
    "Demasiados intentos de registro desde esta dirección. Inténtalo de nuevo más tarde.";

  const hits = new Map<string, number[]>();

  function pruneExpired(currentTime: number) {
    const cutoff = currentTime - windowMs;
    for (const [key, timestamps] of hits) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        hits.delete(key);
      } else if (fresh.length !== timestamps.length) {
        hits.set(key, fresh);
      }
    }
  }

  function check(key: string): RateLimitCheckResult {
    const currentTime = now();
    const cutoff = currentTime - windowMs;
    const existing = hits.get(key);
    const fresh = existing ? existing.filter((ts) => ts > cutoff) : [];

    if (fresh.length >= maxRequests) {
      hits.set(key, fresh);
      const oldestInWindow = fresh[0] ?? currentTime;
      const retryAfterMs = Math.max(1000, oldestInWindow + windowMs - currentTime);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    if (!existing && hits.size >= maxTrackedKeys) {
      pruneExpired(currentTime);
      if (hits.size >= maxTrackedKeys) {
        const oldestKey = hits.keys().next().value;
        if (oldestKey !== undefined) hits.delete(oldestKey);
      }
    }

    fresh.push(currentTime);
    hits.set(key, fresh);

    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - fresh.length),
      retryAfterSeconds: 0,
    };
  }

  const middleware: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
    const key = keyGenerator(req);
    const result = check(key);
    if (!result.allowed) {
      res.setHeader("Retry-After", String(result.retryAfterSeconds));
      log.warn(
        { ip: key, path: req.originalUrl || req.path, retryAfterSeconds: result.retryAfterSeconds },
        "Solicitud bloqueada por límite de frecuencia",
      );
      res.status(429).json({
        error: message,
        retryAfterSeconds: result.retryAfterSeconds,
      });
      return;
    }
    next();
  };

  return {
    check,
    middleware,
    reset: () => hits.clear(),
    size: () => hits.size,
  };
}

export function createFailureRateLimiter(
  options: FailureRateLimiterOptions,
): FailureRateLimiter {
  const windowMs = Math.max(1000, options.windowMs);
  const maxFailures = Math.max(1, options.maxFailures);
  const maxTrackedKeys = Math.max(100, options.maxTrackedKeys ?? 10_000);
  const now = options.now ?? (() => Date.now());
  const failures = new Map<string, number[]>();

  function pruneExpired(currentTime: number) {
    const cutoff = currentTime - windowMs;
    for (const [key, timestamps] of failures) {
      const fresh = timestamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) {
        failures.delete(key);
      } else if (fresh.length !== timestamps.length) {
        failures.set(key, fresh);
      }
    }
  }

  function isBlocked(key: string): RateLimitCheckResult {
    const currentTime = now();
    const cutoff = currentTime - windowMs;
    const existing = failures.get(key);
    const fresh = existing ? existing.filter((ts) => ts > cutoff) : [];

    if (fresh.length === 0) {
      if (existing) failures.delete(key);
      return { allowed: true, remaining: maxFailures, retryAfterSeconds: 0 };
    }

    if (fresh.length !== existing?.length) {
      failures.set(key, fresh);
    }

    if (fresh.length >= maxFailures) {
      const oldest = fresh[0] ?? currentTime;
      const retryAfterMs = Math.max(1000, oldest + windowMs - currentTime);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, maxFailures - fresh.length),
      retryAfterSeconds: 0,
    };
  }

  function recordFailure(key: string): RateLimitCheckResult {
    const currentTime = now();
    const cutoff = currentTime - windowMs;
    const existing = failures.get(key);
    const fresh = existing ? existing.filter((ts) => ts > cutoff) : [];

    if (!existing && failures.size >= maxTrackedKeys) {
      pruneExpired(currentTime);
      if (failures.size >= maxTrackedKeys) {
        const oldestKey = failures.keys().next().value;
        if (oldestKey !== undefined) failures.delete(oldestKey);
      }
    }

    fresh.push(currentTime);
    failures.set(key, fresh);

    if (fresh.length >= maxFailures) {
      const oldest = fresh[0] ?? currentTime;
      const retryAfterMs = Math.max(1000, oldest + windowMs - currentTime);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, maxFailures - fresh.length),
      retryAfterSeconds: 0,
    };
  }

  return {
    isBlocked,
    recordFailure,
    clearKey: (key: string) => {
      failures.delete(key);
    },
    reset: () => failures.clear(),
    size: () => failures.size,
  };
}

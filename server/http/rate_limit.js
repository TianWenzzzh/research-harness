// 匿名会话/ IP 哈希窗口限流与每日运行预算（基于 SQLite rate_limits 原子事务）。
import { sha256Hex } from '../hash.js';
import { HttpError } from '../errors.js';

export function hashIp(ip) {
  return sha256Hex(`sa-ip|${String(ip || 'unknown')}`);
}

export function clientIp(req, config) {
  if (config.trustProxy) {
    const xff = req.headers?.['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim() !== '') return xff.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function createQuotaService({ store, config, now = () => Date.now() }) {
  const rate = config.rate;

  function keys(anonId, ipHash) {
    return {
      anon: `anon:${anonId}:runs`,
      ip: `ip:${ipHash}:runs`,
      daily: 'global:day:runs'
    };
  }

  function tokenQuota(nowMs) {
    const dayStartMs = Math.floor(nowMs / 86400000) * 86400000;
    const used = store.sumUsageSince({ since: new Date(dayStartMs).toISOString(), kind: 'llm' });
    const limit = config.llm.dailyTokenBudget;
    return {
      limit,
      used: used.tokens,
      remaining: Math.max(0, limit - used.tokens),
      windowSeconds: 86400,
      resetAt: new Date(dayStartMs + 86400000).toISOString()
    };
  }

  function buildQuota(anonId) {
    const nowMs = now();
    const k = keys(anonId, 'none');
    const runs = store.peekRateLimit({ key: k.anon, windowSeconds: rate.windowSeconds, limit: rate.anonRunsPerWindow, nowMs });
    const daily = store.peekRateLimit({ key: k.daily, windowSeconds: 86400, limit: rate.dailyRunBudget, nowMs });
    return {
      runs: { limit: runs.limit, used: runs.used, remaining: runs.remaining, windowSeconds: runs.windowSeconds, resetAt: runs.resetAt },
      daily: { limit: daily.limit, used: daily.used, remaining: daily.remaining, windowSeconds: daily.windowSeconds, resetAt: daily.resetAt },
      tokens: tokenQuota(nowMs)
    };
  }

  /** 原子消费匿名/ IP / 每日预算；任一超限则回滚全部，返回 429 所需信息。 */
  function consumeRunQuota({ anonId, ipHash }) {
    const nowMs = now();
    const k = keys(anonId, ipHash);
    const checks = [
      { key: k.anon, windowSeconds: rate.windowSeconds, limit: rate.anonRunsPerWindow },
      { key: k.ip, windowSeconds: rate.windowSeconds, limit: rate.ipRunsPerWindow },
      { key: k.daily, windowSeconds: 86400, limit: rate.dailyRunBudget }
    ];
    const result = store.consumeRateLimits({ checks, nowMs, nowIso: new Date(nowMs).toISOString() });
    if (!result.allowed) {
      const exceeded = result.exceeded;
      const code = exceeded.key === k.daily ? 'BUDGET_EXCEEDED' : 'RATE_LIMITED';
      const message = code === 'BUDGET_EXCEEDED'
        ? '今日运行预算已耗尽，请明日再试'
        : '匿名运行额度已用完，请稍后再试';
      const details = {
        limit: exceeded.limit,
        remaining: 0,
        retryAfterSeconds: exceeded.retryAfterSeconds,
        resetAt: exceeded.resetAt
      };
      throw new HttpError(429, code, message, { details, headers: { 'Retry-After': String(exceeded.retryAfterSeconds) } });
    }
    const byKey = new Map(result.results.map((r) => [r.key, r]));
    const runState = byKey.get(k.anon);
    const dailyState = byKey.get(k.daily);
    const quota = {
      runs: {
        limit: runState.limit,
        used: runState.used,
        remaining: runState.remaining,
        windowSeconds: rate.windowSeconds,
        resetAt: runState.resetAt
      },
      daily: {
        limit: dailyState.limit,
        used: dailyState.used,
        remaining: dailyState.remaining,
        windowSeconds: 86400,
        resetAt: dailyState.resetAt
      },
      tokens: tokenQuota(now())
    };
    return { quota, ipRemaining: byKey.get(k.ip).remaining };
  }

  return { buildQuota, consumeRunQuota };
}

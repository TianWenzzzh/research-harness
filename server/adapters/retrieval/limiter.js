// 每源最小间隔限速器：串行排队，确保同一上游两次请求间隔 >= intervalMs。
export function createRateLimiter(intervalMs = 0, { now = () => Date.now(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const interval = Math.max(0, Number(intervalMs) || 0);
  let tail = Promise.resolve();
  let lastAt = -Infinity;
  function wait() {
    const scheduled = tail.then(async () => {
      if (interval > 0) {
        const current = now();
        const delay = Math.max(0, lastAt + interval - current);
        if (delay > 0) await sleep(delay);
        lastAt = now();
      }
    });
    tail = scheduled.catch(() => {});
    return scheduled;
  }
  return { wait, intervalMs: interval };
}

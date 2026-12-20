'use strict';
// T-29B 并发队列与每源限速器单测：并发上限、队列上限、超时、优雅排空、最小间隔。
const { test } = require('node:test');
const assert = require('node:assert/strict');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

test('T-29B 队列：并发不超过上限、排队顺序执行、maxActiveObserved 正确', async () => {
  const { JobQueue } = await import('../../server/jobs/queue.js');
  const { createMetrics } = await import('../../server/metrics.js');
  const metrics = createMetrics();
  const queue = new JobQueue({ maxConcurrency: 2, maxQueue: 10, timeoutMs: 5000, metrics });
  const order = [];
  let running = 0;
  let maxRunning = 0;
  const tasks = [];
  for (let i = 0; i < 5; i += 1) {
    tasks.push(queue.enqueue(async () => {
      running += 1;
      maxRunning = Math.max(maxRunning, running);
      order.push(`start-${i}`);
      await sleep(20);
      order.push(`end-${i}`);
      running -= 1;
      return i;
    }));
  }
  const results = await Promise.all(tasks);
  assert.deepEqual(results, [0, 1, 2, 3, 4]);
  assert.equal(maxRunning <= 2, true, `并发应 <=2，实际 ${maxRunning}`);
  assert.equal(queue.stats().maxActiveObserved, 2);
  assert.equal(queue.stats().active, 0);
  assert.equal(queue.stats().queued, 0);
  assert.equal(metrics.snapshot().gauges.queue_active, 0);
  assert.equal(metrics.snapshot().gauges.queue_depth, 0);
  // 前两个任务应在后续任务之前开始
  assert.equal(order[0].startsWith('start-'), true);
  assert.equal(order[1].startsWith('start-'), true);
  assert.equal(order[2].startsWith('end-'), true);
});

test('T-29B 队列：队列满返回 QUEUE_FULL、任务超时 JOB_TIMEOUT、关闭排空', async () => {
  const { JobQueue } = await import('../../server/jobs/queue.js');
  const { createMetrics } = await import('../../server/metrics.js');
  const metrics = createMetrics();
  const queue = new JobQueue({ maxConcurrency: 1, maxQueue: 0, timeoutMs: 5000, metrics });
  let releaseFirst;
  const first = queue.enqueue(() => new Promise((resolve) => { releaseFirst = resolve; }));
  await sleep(0);
  await assert.rejects(() => queue.enqueue(async () => 'second'), (err) => err.code === 'QUEUE_FULL');
  assert.equal(metrics.snapshot().counters.queue_rejected_total, 1);
  releaseFirst('first');
  assert.equal(await first, 'first');

  const timeoutQueue = new JobQueue({ maxConcurrency: 1, maxQueue: 2, timeoutMs: 25 });
  await assert.rejects(() => timeoutQueue.enqueue(() => new Promise(() => {})), (err) => err.code === 'JOB_TIMEOUT');
  assert.equal(await timeoutQueue.enqueue(async () => 'after-timeout'), 'after-timeout');

  const closeQueue = new JobQueue({ maxConcurrency: 2, maxQueue: 2, timeoutMs: 1000 });
  const slow1 = closeQueue.enqueue(async () => { await sleep(30); return 'a'; });
  const slow2 = closeQueue.enqueue(async () => { await sleep(15); return 'b'; });
  const closed = await closeQueue.close({ drainMs: 500 });
  assert.equal(closed, true);
  assert.deepEqual(await Promise.all([slow1, slow2]), ['a', 'b']);
  await assert.rejects(() => closeQueue.enqueue(async () => 'late'), (err) => err.code === 'QUEUE_FULL');
});

test('T-29B 限速器：同一源两次请求间隔不小于 minInterval（确定性时钟）', async () => {
  const { createRateLimiter } = await import('../../server/adapters/retrieval/limiter.js');
  let nowMs = 1000;
  const sleeps = [];
  const limiter = createRateLimiter(100, {
    now: () => nowMs,
    sleep: async (ms) => { sleeps.push(ms); nowMs += ms; }
  });
  await limiter.wait();
  assert.deepEqual(sleeps, []);
  await limiter.wait();
  assert.deepEqual(sleeps, [100]);
  await Promise.all([limiter.wait(), limiter.wait()]);
  assert.equal(sleeps.length, 3);
  assert.equal(sleeps.every((ms) => ms === 100), true);
});

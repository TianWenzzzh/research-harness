// 有界并发任务队列：并发上限、队列上限、单任务超时、优雅排空、指标。
export class QueueFullError extends Error {
  constructor(message = '排队任务已满') {
    super(message);
    this.name = 'QueueFullError';
    this.code = 'QUEUE_FULL';
  }
}

export class JobQueue {
  constructor({
    maxConcurrency = 2,
    maxQueue = 32,
    timeoutMs = 60000,
    metrics = null,
    logger = null,
    now = () => Date.now()
  } = {}) {
    this.maxConcurrency = Math.max(1, Number.isInteger(maxConcurrency) ? maxConcurrency : 2);
    this.maxQueue = Math.max(0, Number.isInteger(maxQueue) ? maxQueue : 32);
    this.timeoutMs = Math.max(0, Number.isInteger(timeoutMs) ? timeoutMs : 60000);
    this.metrics = metrics;
    this.logger = logger;
    this.now = now;
    this.queue = [];
    this.active = 0;
    this.maxActiveObserved = 0;
    this.closing = false;
    this.idleWaiters = [];
    this.updateGauges();
  }

  updateGauges() {
    if (!this.metrics) return;
    this.metrics.setGauge('queue_depth', this.queue.length);
    this.metrics.setGauge('queue_active', this.active);
  }

  canAccept() {
    if (this.closing) return false;
    return this.active < this.maxConcurrency || this.queue.length < this.maxQueue;
  }

  stats() {
    return {
      active: this.active,
      queued: this.queue.length,
      maxConcurrency: this.maxConcurrency,
      maxQueue: this.maxQueue,
      maxActiveObserved: this.maxActiveObserved,
      closing: this.closing
    };
  }

  enqueue(taskFn, meta = {}) {
    if (typeof taskFn !== 'function') return Promise.reject(new TypeError('enqueue 需要函数'));
    if (!this.canAccept()) {
      if (this.metrics) this.metrics.inc('queue_rejected_total');
      return Promise.reject(new QueueFullError());
    }
    return new Promise((resolve, reject) => {
      this.queue.push({ taskFn, meta, resolve, reject });
      this.updateGauges();
      this.drain();
    });
  }

  drain() {
    while (this.active < this.maxConcurrency && this.queue.length > 0) {
      const item = this.queue.shift();
      this.active += 1;
      this.maxActiveObserved = Math.max(this.maxActiveObserved, this.active);
      this.updateGauges();
      this.runItem(item);
    }
    this.notifyIdle();
  }

  async runItem(item) {
    let timer = null;
    let timeoutReject = null;
    try {
      const task = Promise.resolve().then(() => item.taskFn());
      if (this.timeoutMs > 0) {
        const timeoutPromise = new Promise((_, reject) => {
          timer = setTimeout(() => {
            const err = new Error(`任务超时（${this.timeoutMs} ms）`);
            err.code = 'JOB_TIMEOUT';
            reject(err);
          }, this.timeoutMs);
        });
        timeoutReject = timeoutPromise;
        const result = await Promise.race([task, timeoutReject]);
        item.resolve(result);
      } else {
        const result = await task;
        item.resolve(result);
      }
    } catch (err) {
      item.reject(err);
    } finally {
      if (timer) clearTimeout(timer);
      this.active -= 1;
      this.updateGauges();
      this.drain();
    }
  }

  notifyIdle() {
    if (this.active === 0 && this.queue.length === 0) {
      const waiters = this.idleWaiters.splice(0, this.idleWaiters.length);
      for (const w of waiters) w();
    }
  }

  async close({ drainMs = 5000 } = {}) {
    this.closing = true;
    if (this.active === 0 && this.queue.length === 0) return true;
    return new Promise((resolve) => {
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        resolve(ok);
      };
      const timer = setTimeout(() => {
        // 超时：拒绝队列中尚未开始的任务
        while (this.queue.length > 0) {
          const item = this.queue.shift();
          const err = new Error('服务正在关闭，任务未执行');
          err.code = 'SERVICE_UNAVAILABLE';
          item.reject(err);
        }
        this.updateGauges();
        finish(false);
      }, Math.max(1, drainMs));
      if (timer.unref) timer.unref();
      this.idleWaiters.push(() => {
        clearTimeout(timer);
        finish(true);
      });
    });
  }
}

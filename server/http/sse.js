// SSE 订阅/广播：snapshot + 实时事件、心跳、终止关闭、优雅关闭清理。
export class SseHub {
  constructor({ heartbeatMs = 15000, metrics = null, logger = null } = {}) {
    this.heartbeatMs = Math.max(1000, Number(heartbeatMs) || 15000);
    this.metrics = metrics;
    this.logger = logger;
    this.subs = new Map();
  }

  count() {
    let n = 0;
    for (const set of this.subs.values()) n += set.size;
    return n;
  }

  writeEvent(res, event, data, id) {
    if (res.writableEnded || res.destroyed) return false;
    let frame = '';
    if (id !== undefined && id !== null) frame += `id: ${id}\n`;
    frame += `event: ${event}\n`;
    frame += `data: ${JSON.stringify(data)}\n\n`;
    try {
      res.write(frame);
      if (this.metrics) this.metrics.inc('sse_events_sent_total');
      return true;
    } catch {
      return false;
    }
  }

  subscribe(runId, req, res, { snapshot = null, terminal = null } = {}) {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.flushHeaders?.();
    res.write('retry: 3000\n\n');
    if (this.metrics) {
      this.metrics.inc('sse_connections_opened_total');
      this.metrics.setGauge('sse_connections_open', this.count() + 1);
    }
    if (!this.subs.has(runId)) this.subs.set(runId, new Set());
    const entry = { res, closed: false, heartbeat: null };
    const cleanup = () => {
      if (entry.closed) return;
      entry.closed = true;
      if (entry.heartbeat) clearInterval(entry.heartbeat);
      const set = this.subs.get(runId);
      if (set) {
        set.delete(entry);
        if (set.size === 0) this.subs.delete(runId);
      }
      if (this.metrics) this.metrics.setGauge('sse_connections_open', this.count());
    };
    entry.cleanup = cleanup;
    this.subs.get(runId).add(entry);
    req.on('close', cleanup);
    res.on('close', cleanup);

    if (snapshot !== null) this.writeEvent(res, 'snapshot', snapshot);
    if (terminal) {
      this.writeEvent(res, 'done', terminal);
      cleanup();
      if (!res.writableEnded) res.end();
      return entry;
    }
    entry.heartbeat = setInterval(() => {
      if (res.writableEnded || res.destroyed) {
        cleanup();
        return;
      }
      try { res.write(': ping\n\n'); } catch { cleanup(); }
    }, this.heartbeatMs);
    if (entry.heartbeat.unref) entry.heartbeat.unref();
    return entry;
  }

  publish(runId, event, data, id) {
    const set = this.subs.get(runId);
    if (!set) return;
    for (const entry of [...set]) {
      if (entry.closed || entry.res.writableEnded || entry.res.destroyed) {
        entry.cleanup();
        continue;
      }
      this.writeEvent(entry.res, event, data, id);
    }
  }

  closeRun(runId, data, event = 'done') {
    const set = this.subs.get(runId);
    if (!set) return;
    for (const entry of [...set]) {
      if (!entry.closed) {
        this.writeEvent(entry.res, event, data);
        entry.cleanup();
        if (!entry.res.writableEnded) {
          try { entry.res.end(); } catch { /* ignore */ }
        }
      }
    }
    this.subs.delete(runId);
  }

  closeAll() {
    for (const [runId, set] of [...this.subs.entries()]) {
      for (const entry of [...set]) {
        entry.cleanup();
        if (!entry.res.writableEnded) {
          try { entry.res.end(); } catch { /* ignore */ }
        }
      }
      this.subs.delete(runId);
    }
    if (this.metrics) this.metrics.setGauge('sse_connections_open', 0);
  }
}

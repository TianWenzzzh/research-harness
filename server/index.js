// 云端服务入口：仅从环境变量读取配置；提供 /api/* 与云端前端；SIGINT/SIGTERM 优雅关闭。
import { createCloudApp } from './app.js';

const app = createCloudApp();
let shuttingDown = false;

async function main() {
  const addr = await app.listen();
  app.logger.info({
    event: 'server_started',
    host: addr.host,
    port: addr.port,
    dataDir: app.config.dataDir,
    llmConfigured: Boolean(app.config.llm.key),
    retrievalProviders: app.config.retrieval.providers,
    metricsEnabled: Boolean(app.config.metricsToken)
  }, 'study-agent-cloud listening');

  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    app.logger.info({ event: 'server_stopping', signal }, 'graceful shutdown started');
    try {
      await app.close();
    } catch (err) {
      app.logger.error({ event: 'shutdown_error', error: app.redactor.redactString(err?.message || String(err)) }, 'shutdown error');
    }
    process.exit(0);
  }
  process.on('SIGINT', () => { shutdown('SIGINT'); });
  process.on('SIGTERM', () => { shutdown('SIGTERM'); });
}

process.on('unhandledRejection', (reason) => {
  try {
    app.logger.error({ event: 'unhandled_rejection', error: app.redactor.redactString(reason?.message || String(reason)) }, 'unhandled rejection');
  } catch { /* ignore */ }
});
process.on('uncaughtException', (err) => {
  try {
    app.logger.error({ event: 'uncaught_exception', error: app.redactor.redactString(err?.message || String(err)) }, 'uncaught exception');
  } catch { /* ignore */ }
});

main().catch((err) => {
  try {
    app.logger.error({ event: 'startup_failed', error: app.redactor.redactString(err?.message || String(err)) }, 'failed to start');
  } catch {
    process.stderr.write('startup failed\n');
  }
  process.exit(1);
});

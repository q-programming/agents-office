import { createApp } from './app.js';
import { loadConfig } from './config/config.js';
import { createLogger, parseLogLevel } from './utils/logger.js';

const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['127.0.0.1', 'localhost', '::1']);

const logger = createLogger(parseLogLevel(process.env.OFFICE_LOG_LEVEL));
const config = loadConfig();
const app = createApp(config, (message) => logger.info(message));

app.server.listen(config.port, config.host, () => {
  const displayHost = config.host === '0.0.0.0' ? 'localhost' : config.host;
  logger.info(`dashboard  http://${displayHost}:${config.port}`);
  logger.info(`token file ${config.dataDir}/token (hooks read this automatically)`);
  if (!LOOPBACK_HOSTS.has(config.host)) {
    logger.warn(
      'listening beyond loopback. /ingest needs the token, but the dashboard and /api/state are readable by anyone who can reach this port. Keep it on a trusted network (in Docker, publish it on 127.0.0.1 only).',
    );
  }
});

let shuttingDown = false;

function shutdown(exitCode: number): void {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  app
    .stop()
    .catch((error: unknown) => logger.error(`shutdown failed: ${String(error)}`))
    .finally(() => process.exit(exitCode));
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
process.on('unhandledRejection', (reason) => {
  logger.error(
    `unhandled rejection: ${reason instanceof Error ? (reason.stack ?? reason.message) : String(reason)}`,
  );
});
process.on('uncaughtException', (error) => {
  logger.error(`uncaught exception: ${error.stack ?? error.message}`);
  shutdown(1);
});

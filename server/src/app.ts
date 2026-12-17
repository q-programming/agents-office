import { createServer, type Server } from 'node:http';
import type { RawHook } from './adapters/util.js';
import type { Config } from './config/config.js';
import { AgentState } from './domain/agent-state.js';
import { sendJson } from './http/respond.js';
import { createRouter } from './http/router.js';
import { HttpStatus } from './http/status.js';
import { Hub } from './services/hub.js';
import { IngestService } from './services/ingest.js';

const SWEEP_INTERVAL_MS = 5_000;
const HEARTBEAT_INTERVAL_MS = 20_000;
const HEADERS_TIMEOUT_MS = 15_000;
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_CONNECTIONS = 256;
const DEFAULT_SHUTDOWN_TIMEOUT_MS = 5_000;

export interface App {
  server: Server;
  state: AgentState;
  hub: Hub;
  /** Stops timers, ends SSE clients and resolves once the server has closed (or the timeout forced it). */
  stop(timeoutMs?: number): Promise<void>;
  ingest(raw: RawHook): Promise<number>;
}

/** Wires state, hub, ingest service and HTTP server together, and starts the sweep and heartbeat timers. */
export function createApp(config: Config, log: (message: string) => void = () => undefined): App {
  const state = new AgentState({
    staleAfterMs: config.staleAfterMs,
    pruneAfterMs: config.pruneAfterMs,
    childPruneAfterMs: config.childPruneAfterMs,
  });
  const hub = new Hub(state);
  const ingest = new IngestService(config, state, hub, log);
  const route = createRouter({ config, state, hub, ingest, log });

  const server = createServer((request, response) => {
    route(request, response).catch((error: unknown) => {
      log(`request error: ${error instanceof Error ? error.message : String(error)}`);
      if (response.headersSent) {
        response.end();
        return;
      }
      sendJson(response, HttpStatus.InternalError, { error: 'internal' });
    });
  });

  server.headersTimeout = HEADERS_TIMEOUT_MS;
  server.requestTimeout = REQUEST_TIMEOUT_MS;
  server.maxConnections = MAX_CONNECTIONS;

  const sweepTimer = setInterval(() => hub.publish(state.sweep()), SWEEP_INTERVAL_MS);
  const heartbeatTimer = setInterval(() => hub.heartbeat(), HEARTBEAT_INTERVAL_MS);
  sweepTimer.unref();
  heartbeatTimer.unref();

  return {
    server,
    state,
    hub,
    ingest: (raw) => ingest.ingest(raw),
    stop(timeoutMs = DEFAULT_SHUTDOWN_TIMEOUT_MS): Promise<void> {
      clearInterval(sweepTimer);
      clearInterval(heartbeatTimer);
      return new Promise<void>((resolve) => {
        const forceTimer = setTimeout(() => {
          log('shutdown timed out, closing remaining connections');
          server.closeAllConnections();
          resolve();
        }, timeoutMs);
        forceTimer.unref();
        server.close(() => {
          clearTimeout(forceTimer);
          resolve();
        });
        hub.close();
        server.closeIdleConnections();
      });
    },
  };
}

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Config } from '../config/config.js';
import type { AgentState } from '../domain/agent-state.js';
import type { Hub } from '../services/hub.js';
import type { IngestService } from '../services/ingest.js';
import { parseEnvelope } from './envelope.js';
import { readBody, sendJson } from './respond.js';
import { isAuthorized, isHostAllowed } from './security.js';
import { serveStatic } from './static.js';
import { HttpStatus } from './status.js';

/** Upper bound on concurrent /events streams; further clients get 503. */
export const MAX_SSE_CLIENTS = 100;

/** Exactly the files the installer needs; nothing else under the collector directory is reachable. */
export const COLLECTOR_FILES: ReadonlySet<string> = new Set(['cli.mjs', 'agents-office-hook.mjs']);
const COLLECTOR_PREFIX = '/collector/';
export const COLLECTOR_HEADER = 'x-agents-office-collector';

export interface RouterDeps {
  config: Config;
  state: AgentState;
  hub: Hub;
  ingest: IngestService;
  log?: (message: string) => void;
}

/** Builds the request handler: POST /ingest, GET /events, /api/state, /api/health and the static web app. */
export function createRouter({
  config,
  state,
  hub,
  ingest,
  log = () => undefined,
}: RouterDeps): (request: IncomingMessage, response: ServerResponse) => Promise<void> {
  async function handleIngest(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (!isAuthorized(request, config.token)) {
      sendJson(response, HttpStatus.Unauthorized, { error: 'unauthorized' });
      return;
    }
    checkCollectorVersion(request);
    const body = await readBody(request);
    if (body === undefined) {
      sendJson(response, HttpStatus.PayloadTooLarge, { error: 'too large' });
      return;
    }
    const envelope = parseEnvelope(body);
    if (!envelope) {
      sendJson(response, HttpStatus.BadRequest, { error: 'bad envelope' });
      return;
    }
    const accepted = await ingest.ingest(envelope);
    sendJson(response, HttpStatus.Accepted, { accepted });
  }

  async function serveCollector(name: string, response: ServerResponse): Promise<void> {
    if (!COLLECTOR_FILES.has(name)) {
      sendJson(response, HttpStatus.NotFound, { error: 'not found' });
      return;
    }
    let data: Buffer;
    try {
      data = await readFile(join(config.collectorDir, name));
    } catch {
      sendJson(response, HttpStatus.NotFound, { error: 'not found' });
      return;
    }
    response.writeHead(HttpStatus.Ok, {
      'Content-Type': 'text/javascript; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Agents-Office-Version': config.version,
    });
    response.end(data);
  }

  const warnedVersions = new Set<string>();
  function checkCollectorVersion(request: IncomingMessage): void {
    const raw = request.headers[COLLECTOR_HEADER];
    const reported = (Array.isArray(raw) ? raw[0] : raw)?.slice(0, 64);
    if (reported && reported !== config.version && !warnedVersions.has(reported)) {
      warnedVersions.add(reported);
      log(
        `warn: collector version ${JSON.stringify(reported)} differs from server ${JSON.stringify(config.version)}; reinstall hooks from this dashboard to update`,
      );
    }
  }

  return async (request, response) => {
    const url = request.url ?? '/';
    const path = url.split('?')[0] ?? '/';
    const method = request.method ?? 'GET';

    if (!isHostAllowed(request, config.allowedHosts ?? [])) {
      sendJson(response, HttpStatus.Forbidden, { error: 'forbidden host' });
      return;
    }
    if (method === 'POST' && path === '/ingest') {
      await handleIngest(request, response);
      return;
    }
    if (method === 'GET' && path === '/events') {
      if (hub.clientCount >= MAX_SSE_CLIENTS) {
        sendJson(response, HttpStatus.ServiceUnavailable, { error: 'too many clients' });
        return;
      }
      hub.add(response);
      return;
    }
    if (method === 'GET' && path === '/api/state') {
      sendJson(response, HttpStatus.Ok, hub.snapshot());
      return;
    }
    if (method === 'GET' && path === '/api/health') {
      sendJson(response, HttpStatus.Ok, {
        ok: true,
        agents: state.agents.size,
        clients: hub.clientCount,
        version: config.version,
      });
      return;
    }
    if ((method === 'GET' || method === 'HEAD') && path.startsWith(COLLECTOR_PREFIX)) {
      await serveCollector(path.slice(COLLECTOR_PREFIX.length), response);
      return;
    }
    if (method === 'GET' || method === 'HEAD') {
      await serveStatic(config.webDir, url, response);
      return;
    }
    response.writeHead(HttpStatus.MethodNotAllowed).end();
  };
}

import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import type { Config } from '../../src/config/config.js';
import { AgentState } from '../../src/domain/agent-state.js';
import { createRouter, MAX_SSE_CLIENTS } from '../../src/http/router.js';
import type { Hub } from '../../src/services/hub.js';
import type { IngestService } from '../../src/services/ingest.js';

describe('router SSE cap', () => {
  it('answers 503 once the client limit is reached', async () => {
    const hub = { clientCount: MAX_SSE_CLIENTS, add: vi.fn() } as unknown as Hub;
    const route = createRouter({
      config: { token: 't'.repeat(20), webDir: '/none' } as Config,
      state: new AgentState({ staleAfterMs: 1, pruneAfterMs: 1, childPruneAfterMs: 1 }),
      hub,
      ingest: {} as IngestService,
    });
    const writeHead = vi.fn().mockReturnThis();
    const response = { writeHead, end: vi.fn() } as unknown as ServerResponse;
    await route(
      { url: '/events', method: 'GET', headers: { host: 'localhost:3333' } } as IncomingMessage,
      response,
    );
    expect(writeHead.mock.calls[0]?.[0]).toBe(503);
    expect((hub as unknown as { add: unknown }).add).not.toHaveBeenCalled();
  });
});

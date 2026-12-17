import { Provider } from '@office/shared';
import { describe, expect, it, vi } from 'vitest';
import type { Config } from '../../src/config/config.js';
import { AgentState } from '../../src/domain/agent-state.js';
import { Hub } from '../../src/services/hub.js';
import { IngestService } from '../../src/services/ingest.js';
import { loadFixture } from '../helpers.js';

const config = { debug: false, extraTranscriptRoots: [] } as unknown as Config;

describe('IngestService', () => {
  it('normalizes hooks, applies them to state, publishes and records capabilities', async () => {
    const state = new AgentState();
    const hub = new Hub(state);
    const publish = vi.spyOn(hub, 'publish');
    const service = new IngestService(config, state, hub);
    let produced = 0;
    for (const hook of loadFixture('droid1')) {
      produced += await service.ingest({
        provider: Provider.Droid,
        event: hook.label,
        receivedAt: hook.recvAt,
        payload: hook.payload,
      });
    }
    expect(produced).toBeGreaterThan(0);
    expect(state.agents.size).toBeGreaterThan(0);
    expect(publish).toHaveBeenCalledTimes(produced);
    expect(hub.capabilities[Provider.Droid]).toBeDefined();
  });

  it('returns 0 for unknown hooks and logs redacted debug output only when enabled', async () => {
    const state = new AgentState();
    const log = vi.fn();
    const quiet = new IngestService(config, state, new Hub(state), log);
    const raw = { provider: Provider.Droid, event: 'Nope', receivedAt: 1, payload: {} };
    expect(await quiet.ingest(raw)).toBe(0);
    expect(log).not.toHaveBeenCalled();
    const loud = new IngestService({ ...config, debug: true }, state, new Hub(state), log);
    await loud.ingest(raw);
    expect(log).toHaveBeenCalledTimes(1);
  });
});

import { Provider } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { buildCapabilities } from '../../src/services/capabilities.js';

describe('buildCapabilities', () => {
  it('marks only seen providers as installed', () => {
    const capabilities = buildCapabilities(new Set([Provider.Droid]));
    expect(capabilities[Provider.Droid]?.installed).toBe(true);
    expect(capabilities[Provider.Copilot]?.installed).toBe(false);
    expect(capabilities[Provider.Codex]?.attention).toBe(false);
  });
});

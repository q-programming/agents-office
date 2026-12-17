import { AgentStatus, Provider, type Agent } from '@office/shared';

/** Builds a minimal valid Agent for component tests. */
export function makeAgent(overrides: Partial<Agent> = {}): Agent {
  return {
    id: 'copilot:a1',
    rawId: 'a1',
    sessionId: 's1',
    provider: Provider.Copilot,
    children: [],
    unlinked: false,
    isRoot: true,
    placeholder: false,
    name: 'Agent One',
    task: 'Fix bug',
    currentActivity: '',
    status: AgentStatus.Working,
    startedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    recent: [],
    ...overrides,
  };
}

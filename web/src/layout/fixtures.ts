import { AgentStatus, Provider, type Agent, type SessionInfo } from '@office/shared';

export function makeAgent(id: string, over: Partial<Agent> = {}): Agent {
  return {
    id,
    rawId: `${id}-raw-0123456789`,
    sessionId: `${id}-session-0123`,
    provider: Provider.Droid,
    children: [],
    unlinked: false,
    isRoot: true,
    placeholder: false,
    name: id,
    task: `task ${id}`,
    currentActivity: `doing ${id}`,
    status: AgentStatus.Working,
    startedAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    cwd: `/work/${id}`,
    recent: [],
    ...over,
  };
}

export function makeSession(root: Agent, over: Partial<SessionInfo> = {}): SessionInfo {
  return {
    id: `${root.provider}:${root.sessionId}`,
    provider: root.provider,
    sessionId: root.sessionId,
    cwd: root.cwd,
    rootAgentId: root.id,
    startedAt: root.startedAt,
    updatedAt: root.updatedAt,
    ended: false,
    ...over,
  };
}

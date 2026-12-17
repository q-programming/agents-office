import {
  ServerMessageKind,
  type Agent,
  type Capabilities,
  type ServerMessage,
  type SessionInfo,
} from '@office/shared';

/** Server-driven slice of the store. */
export interface LiveData {
  agents: Record<string, Agent>;
  sessions: SessionInfo[];
  capabilities: Capabilities;
}

/** Pure reducer for one server message. A snapshot replaces everything, a patch merges. */
export function applyMessage(current: LiveData, message: ServerMessage): LiveData {
  if (message.kind === ServerMessageKind.Snapshot) {
    const agents: Record<string, Agent> = {};
    for (const agent of message.data.agents) {
      agents[agent.id] = agent;
    }
    return { agents, sessions: message.data.sessions, capabilities: message.data.capabilities };
  }
  const agents = { ...current.agents };
  for (const id of message.removed) {
    delete agents[id];
  }
  for (const agent of message.upsert) {
    agents[agent.id] = agent;
  }
  return { agents, sessions: message.sessions, capabilities: current.capabilities };
}

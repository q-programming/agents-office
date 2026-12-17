import type { Agent, AgentEvent, RecentEvent } from '@office/shared';
import { describeAttention } from './attention.js';

const MAX_RECENT_EVENTS = 25;

/** Appends an event to the agent's history, collapsing consecutive repeats and capping the length. */
export function recordRecent(agent: Agent, event: AgentEvent): void {
  const text = event.attention
    ? describeAttention(event.attention.kind, event.attention.message)
    : (event.activity ?? event.type.replace('agent.', ''));
  const entry: RecentEvent = {
    at: event.timestamp,
    type: event.type,
    text,
    detail: event.activityDetail,
  };
  const last = agent.recent[agent.recent.length - 1];
  // Repeats collapse only when the specifics match too, so two different commands under one label both stay visible.
  if (
    last &&
    last.text === entry.text &&
    last.type === entry.type &&
    last.detail === entry.detail
  ) {
    last.at = entry.at;
    return;
  }
  agent.recent.push(entry);
  if (agent.recent.length > MAX_RECENT_EVENTS) {
    agent.recent.shift();
  }
}

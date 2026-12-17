import { AgentStatus, type Agent } from '@office/shared';

const PLACEHOLDER_OPACITY = 0.6;
const DISCONNECTED_OPACITY = 0.7;

const GENERIC_CHILD_NAMES: ReadonlySet<string> = new Set(['Agent', 'Subagent']);
const UNINFORMATIVE_TASKS: ReadonlySet<string> = new Set(['Delegated task', 'Parent unknown']);

/** Opacity of an office node: dimmed for placeholders and disconnected agents. */
export function restingOpacity(agent: Agent): number {
  if (agent.placeholder) {
    return PLACEHOLDER_OPACITY;
  }
  return agent.status === AgentStatus.Disconnected ? DISCONNECTED_OPACITY : 1;
}

/** Droid reports every child as "Subagent", so its delegated task label is the more useful title. */
export function childTitle(agent: Agent): string {
  return GENERIC_CHILD_NAMES.has(agent.name) && !UNINFORMATIVE_TASKS.has(agent.task)
    ? agent.task
    : agent.name;
}

/** Stable non-negative integer derived from an id. */
export function seedOf(id: string): number {
  let hash = 0;
  for (const character of id) {
    hash = (hash * 31 + character.charCodeAt(0)) | 0;
  }
  return Math.abs(hash);
}

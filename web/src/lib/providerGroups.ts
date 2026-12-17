import { ProviderFilter, type Agent, type SessionInfo } from '@office/shared';
import { PROVIDER_ORDER } from '../theme';

export interface ProviderGroupData {
  provider: string;
  rows: { session: SessionInfo; root: Agent }[];
}

function rank(provider: string): number {
  const index = (PROVIDER_ORDER as readonly string[]).indexOf(provider);
  return index === -1 ? PROVIDER_ORDER.length : index;
}

/** Orders providers: known ones in PROVIDER_ORDER, then unknown ones alphabetically. */
export function compareProviders(a: string, b: string): number {
  return rank(a) - rank(b) || a.localeCompare(b);
}

/** Providers that have at least one visible session (root present, not dismissed), in display order. */
export function presentProviders(
  sessions: SessionInfo[],
  agents: Record<string, Agent>,
  dismissed: Record<string, boolean>,
): string[] {
  const found = new Set<string>();
  for (const session of sessions) {
    const root = agents[session.rootAgentId];
    if (root && !dismissed[root.id]) found.add(session.provider);
  }
  return [...found].sort(compareProviders);
}

/** Sidebar groups: only providers with visible sessions, honouring the provider filter. */
export function groupSessions(
  sessions: SessionInfo[],
  agents: Record<string, Agent>,
  dismissed: Record<string, boolean>,
  providerFilter: string = ProviderFilter.All,
): ProviderGroupData[] {
  const groups = new Map<string, ProviderGroupData>();
  for (const session of sessions) {
    if (providerFilter !== ProviderFilter.All && providerFilter !== session.provider) continue;
    const root = agents[session.rootAgentId];
    if (!root || dismissed[root.id]) continue;
    const group = groups.get(session.provider) ?? { provider: session.provider, rows: [] };
    group.rows.push({ session, root });
    groups.set(session.provider, group);
  }
  return [...groups.values()].sort((a, b) => compareProviders(a.provider, b.provider));
}

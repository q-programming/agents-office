import { AgentStatus, Provider } from '@office/shared';

export interface StatusStyle {
  label: string;
  /** Foreground / accent color. */
  color: string;
  /** Translucent fill for badges. */
  background: string;
  /** Border / ring color. */
  ring: string;
}

export const STATUS_STYLE: Record<AgentStatus, StatusStyle> = {
  [AgentStatus.Working]: {
    label: 'Working',
    color: '#38bdf8',
    background: 'rgba(56,189,248,.14)',
    ring: '#38bdf8',
  },
  [AgentStatus.Thinking]: {
    label: 'Thinking',
    color: '#a78bfa',
    background: 'rgba(167,139,250,.14)',
    ring: '#a78bfa',
  },
  [AgentStatus.Waiting]: {
    label: 'Waiting for children',
    color: '#facc15',
    background: 'rgba(250,204,21,.13)',
    ring: '#facc15',
  },
  [AgentStatus.Attention]: {
    label: 'Needs attention',
    color: '#fb923c',
    background: 'rgba(251,146,60,.18)',
    ring: '#fb923c',
  },
  [AgentStatus.Idle]: {
    label: 'Idle',
    color: '#94a3b8',
    background: 'rgba(148,163,184,.12)',
    ring: '#64748b',
  },
  [AgentStatus.Completed]: {
    label: 'Completed',
    color: '#4ade80',
    background: 'rgba(74,222,128,.13)',
    ring: '#4ade80',
  },
  [AgentStatus.Failed]: {
    label: 'Failed',
    color: '#f87171',
    background: 'rgba(248,113,113,.15)',
    ring: '#f87171',
  },
  [AgentStatus.Disconnected]: {
    label: 'Disconnected',
    color: '#64748b',
    background: 'rgba(100,116,139,.12)',
    ring: '#475569',
  },
};

export interface ProviderStyle {
  name: string;
  short: string;
  color: string;
}

export const PROVIDER_STYLE: Record<Provider, ProviderStyle> = {
  [Provider.Copilot]: { name: 'Copilot CLI', short: 'Copilot', color: '#8b5cf6' },
  [Provider.Droid]: { name: 'Factory Droid', short: 'Droid', color: '#f97316' },
  [Provider.Gemini]: { name: 'Gemini CLI', short: 'Gemini', color: '#3b82f6' },
  [Provider.Codex]: { name: 'Codex CLI', short: 'Codex', color: '#10b981' },
  [Provider.Agy]: { name: 'Antigravity CLI', short: 'Antigravity', color: '#ec4899' },
};

/** Style lookup that tolerates providers this build does not know about. */
export function providerStyle(provider: Provider | string): ProviderStyle {
  return (
    PROVIDER_STYLE[provider as Provider] ?? { name: provider, short: provider, color: '#64748b' }
  );
}

/** Display order in the sidebar and filters. */
export const PROVIDER_ORDER: readonly Provider[] = [
  Provider.Copilot,
  Provider.Droid,
  Provider.Gemini,
  Provider.Codex,
  Provider.Agy,
];

/** Stable per-agent accent. The hash is avalanched so similar ids still land far apart, and the muddy olive band is skipped. */
export function agentAccent(id: string): string {
  let hash = 2166136261;
  for (const character of id) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  }
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
  hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
  hash ^= hash >>> 16;
  const unit = (hash >>> 0) / 4294967296;
  const skipFrom = 45;
  const skipTo = 110;
  let hue = unit * (360 - (skipTo - skipFrom));
  if (hue >= skipFrom) {
    hue += skipTo - skipFrom;
  }
  const saturation = 58 + (((hash >>> 8) & 0xff) / 255) * 22;
  const lightness = 38 + (((hash >>> 16) & 0xff) / 255) * 10;
  return `hsl(${hue.toFixed(0)} ${saturation.toFixed(0)}% ${lightness.toFixed(0)}%)`;
}

/** Walks parentId up to the root so a whole process tree shares one accent. */
export function treeAccent(
  agents: Record<string, { id: string; parentId?: string }>,
  id: string,
): string {
  let current = id;
  const seen = new Set<string>();
  while (!seen.has(current)) {
    seen.add(current);
    const parent = agents[current]?.parentId;
    if (!parent) {
      break;
    }
    current = parent;
  }
  return agentAccent(current);
}

/** Amber used for the "without events" silence hint. */
export const SILENCE_COLOR = '#fbbf24';

export interface StateOptions {
  /** Milliseconds without any event before a live agent is marked disconnected. */
  staleAfterMs: number;
  /** Milliseconds a finished or disconnected tree stays visible before it is pruned. */
  pruneAfterMs: number;
  /** Milliseconds a finished sub-agent stays under its parent. Sub-agents are short-lived, so this is much shorter. */
  childPruneAfterMs: number;
  /** Milliseconds of silence after which a waited-on sub-agent is reported as quiet. */
  quietChildAfterMs: number;
  /** Hard cap on agents held in memory; the oldest idle or finished trees are evicted beyond it. */
  maxAgents: number;
  now: () => number;
}

export const DEFAULT_OPTIONS: StateOptions = {
  staleAfterMs: 15 * 60_000,
  pruneAfterMs: 30 * 60_000,
  childPruneAfterMs: 2 * 60_000,
  quietChildAfterMs: 2 * 60_000,
  maxAgents: 5000,
  now: () => Date.now(),
};

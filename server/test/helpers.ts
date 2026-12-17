import { readFileSync } from 'node:fs';
import type { AgentEvent, Provider } from '@office/shared';
import { normalize } from '../src/adapters/normalize.js';
import { AgentState } from '../src/domain/agent-state.js';

export interface CapturedHook {
  label: string;
  recvAt: number;
  payload: unknown;
}

/** Real hook payloads captured from the CLIs, with prompts and responses redacted. */
export function loadFixture(name: string): CapturedHook[] {
  const text = readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8');
  return (JSON.parse(text) as CapturedHook[]).sort((a, b) => a.recvAt - b.recvAt);
}

export function toEvents(provider: Provider, hooks: CapturedHook[]): AgentEvent[] {
  return hooks.flatMap((hook) =>
    normalize({ provider, event: hook.label, receivedAt: hook.recvAt, payload: hook.payload }),
  );
}

export function replay(events: AgentEvent[], state: AgentState = new AgentState()): AgentState {
  for (const event of events) {
    state.apply(event);
  }
  return state;
}

export function mustGet<T>(value: T | undefined, what: string): T {
  if (value === undefined) {
    throw new Error(`expected ${what} to exist`);
  }
  return value;
}

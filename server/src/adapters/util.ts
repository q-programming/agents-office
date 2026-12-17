import { createHash } from 'node:crypto';
import type { Provider } from '@office/shared';

const EVENT_ID_LENGTH = 20;
const EPOCH_MS_THRESHOLD = 1e11;

export interface RawHook {
  provider: Provider;
  event: string;
  receivedAt: number;
  payload: unknown;
}

export type JsonObject = Record<string, unknown>;

export function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/** Copilot sends epoch ms (camelCase) or ISO (PascalCase); fall back to the receive time. */
export function toIso(timestamp: unknown, fallbackMs: number): string {
  if (typeof timestamp === 'number' && Number.isFinite(timestamp)) {
    return new Date(timestamp).toISOString();
  }
  if (typeof timestamp === 'string' && timestamp.length > 0) {
    const numeric = Number(timestamp);
    if (Number.isFinite(numeric) && numeric > EPOCH_MS_THRESHOLD) {
      return new Date(numeric).toISOString();
    }
    const parsed = Date.parse(timestamp);
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  return new Date(fallbackMs).toISOString();
}

/** Deterministic id so a retried or duplicated POST of the same hook is dropped. */
export function buildEventId(...parts: Array<string | number | undefined>): string {
  const joined = parts.map((part) => String(part ?? '')).join('\u0000');
  return createHash('sha256').update(joined).digest('hex').slice(0, EVENT_ID_LENGTH);
}

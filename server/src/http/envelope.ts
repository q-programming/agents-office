import { Provider } from '@office/shared';

export interface IngestEnvelope {
  provider: Provider;
  event: string;
  receivedAt: number;
  payload: unknown;
}

function isProvider(value: unknown): value is Provider {
  return typeof value === 'string' && (Object.values(Provider) as string[]).includes(value);
}

/** Validates the envelope sent by the forwarder. Anything else is rejected before it reaches an adapter. */
export function parseEnvelope(body: string): IngestEnvelope | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return undefined;
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return undefined;
  }
  const candidate = parsed as Record<string, unknown>;
  if (!isProvider(candidate.provider) || typeof candidate.event !== 'string') {
    return undefined;
  }
  const receivedAt = typeof candidate.receivedAt === 'number' ? candidate.receivedAt : Date.now();
  return {
    provider: candidate.provider,
    event: candidate.event,
    receivedAt,
    payload: candidate.payload,
  };
}

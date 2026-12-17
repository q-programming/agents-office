import { EventType, Provider, type AgentEvent } from '@office/shared';
import { asString, buildEventId, isObject, type RawHook } from './util.js';

/**
 * Codex CLI `notify`. PAYLOAD SHAPE UNVERIFIED: built from the Codex docs, never captured from a live CLI.
 * Codex runs the notify program with one JSON argument, currently only
 * `{"type":"agent-turn-complete","thread-id","turn-id","cwd","input-messages","last-assistant-message"}`.
 * `input-messages` and `last-assistant-message` hold prompts and replies and are never read. The payload has no
 * parent identifier, so every thread is a root.
 */
const TURN_COMPLETE = 'agent-turn-complete';
const TURN_FINISHED = 'Finished a turn, ready for input';

export function adaptCodex(raw: RawHook): AgentEvent[] {
  const payload = raw.payload;
  if (!isObject(payload)) {
    return [];
  }
  const type = asString(payload.type) ?? raw.event;
  const threadId = asString(payload['thread-id']) ?? asString(payload.thread_id);
  if (type !== TURN_COMPLETE || !threadId) {
    return [];
  }
  const turnId = asString(payload['turn-id']) ?? asString(payload.turn_id);
  return [
    {
      // The turn id makes a retried POST a duplicate; without one, the receive time keeps distinct turns apart.
      eventId: buildEventId('codex', type, threadId, turnId ?? String(raw.receivedAt)),
      provider: Provider.Codex,
      sessionId: threadId,
      agentId: threadId,
      type: EventType.Idle,
      timestamp: new Date(raw.receivedAt).toISOString(),
      name: 'Codex',
      cwd: asString(payload.cwd),
      activity: TURN_FINISHED,
    },
  ];
}

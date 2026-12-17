import { Provider, type AgentEvent } from '@office/shared';
import { adaptAgy } from './agy.js';
import { adaptCopilot } from './copilot.js';
import { adaptCodex } from './codex.js';
import { adaptDroid } from './droid.js';
import { adaptGemini } from './gemini.js';
import type { RawHook } from './util.js';

/** Routes a raw hook to its provider's adapter. Unknown providers yield no events. */
export function normalize(raw: RawHook): AgentEvent[] {
  switch (raw.provider) {
    case Provider.Copilot:
      return adaptCopilot(raw);
    case Provider.Droid:
      return adaptDroid(raw);
    case Provider.Gemini:
      return adaptGemini(raw);
    case Provider.Codex:
      return adaptCodex(raw);
    case Provider.Agy:
      return adaptAgy(raw);
    default:
      // Unknown provider: never fall through to another adapter.
      return [];
  }
}

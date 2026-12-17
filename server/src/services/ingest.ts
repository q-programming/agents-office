import { Provider, type AgentEvent } from '@office/shared';
import type { RawHook } from '../adapters/util.js';
import { normalize } from '../adapters/normalize.js';
import type { Config } from '../config/config.js';
import type { AgentState } from '../domain/agent-state.js';
import { redact } from '../utils/redact.js';
import { buildCapabilities } from './capabilities.js';
import { lookupSessionTitle, lookupTask } from './enrich.js';
import type { Hub } from './hub.js';

const DELEGATED_TASK = 'Delegated task';
const TITLE_REFRESH_MS = 15_000;

/** Turns raw hooks into events, enriches them from CLI transcripts, applies them to state and publishes the changes. */
export class IngestService {
  private readonly providersSeen = new Set<Provider>();
  private readonly titleCheckedAt = new Map<string, number>();

  constructor(
    private readonly config: Config,
    private readonly state: AgentState,
    private readonly hub: Hub,
    private readonly log: (message: string) => void = () => undefined,
  ) {
    this.hub.capabilities = buildCapabilities(this.providersSeen);
  }

  /** Processes one hook and resolves to the number of events it produced. */
  async ingest(raw: RawHook): Promise<number> {
    if (this.config.debug) {
      this.log(
        `hook ${JSON.stringify(redact({ provider: raw.provider, event: raw.event, payload: raw.payload }))}`,
      );
    }
    const events = normalize(raw);
    for (const normalized of events) {
      const event = await this.withSessionTitle(await this.withTaskLabel(normalized));
      if (!this.providersSeen.has(event.provider)) {
        this.providersSeen.add(event.provider);
        this.hub.capabilities = buildCapabilities(this.providersSeen);
      }
      this.hub.publish(this.state.apply(event));
    }
    return events.length;
  }

  /** Labels live in the CLI's own transcript, which may not exist yet at a child's first event. Retry until found. */
  private async withTaskLabel(event: AgentEvent): Promise<AgentEvent> {
    const known = this.state.agents.get(`${event.provider}:${event.agentId}`);
    const isChild = Boolean(event.parentAgentId ?? known?.parentId);
    const needsLabel = !event.task && (!known || known.task === DELEGATED_TASK);
    if (!isChild || !needsLabel) {
      return event;
    }
    const task = await lookupTask(
      event.provider,
      event.agentId,
      event.transcriptPath,
      this.config.extraTranscriptRoots,
    );
    return task ? { ...event, task } : event;
  }

  /** The CLI names a session after the first message and may rename it later, so root titles are re-read now and then. */
  private async withSessionTitle(event: AgentEvent): Promise<AgentEvent> {
    const key = `${event.provider}:${event.agentId}`;
    const known = this.state.agents.get(key);
    const isRoot = !(event.parentAgentId ?? known?.parentId);
    const now = Date.now();
    const isDue = now - (this.titleCheckedAt.get(key) ?? 0) > TITLE_REFRESH_MS;
    if (!isRoot || !isDue) {
      return event;
    }
    this.titleCheckedAt.set(key, now);
    const title = await lookupSessionTitle(
      event.provider,
      event.sessionId,
      event.transcriptPath,
      this.config.extraTranscriptRoots,
    );
    return title ? { ...event, title } : event;
  }
}

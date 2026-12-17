import {
  ServerMessageKind,
  type Agent,
  type Capabilities,
  type PatchMessage,
  type ServerMessage,
  type SnapshotMessage,
  type Snapshot,
} from '@office/shared';
import type { ServerResponse } from 'node:http';
import type { Changes } from '../domain/changes.js';
import type { AgentState } from '../domain/agent-state.js';

/** Patches are coalesced to at most one per interval to keep network traffic and client re-renders low. */
const FLUSH_INTERVAL_MS = 120;
const SSE_RETRY_MS = 2000;
/** Unflushed bytes beyond which an SSE client is considered stuck and dropped. */
const MAX_CLIENT_BUFFER_BYTES = 1024 * 1024;

/** Fan-out of state to connected SSE clients. */
export class Hub {
  capabilities: Capabilities = {};

  private readonly clients = new Set<ServerResponse>();
  private readonly dirty = new Set<string>();
  private readonly removed = new Set<string>();
  private sequence = 0;
  private flushTimer: NodeJS.Timeout | undefined;

  constructor(private readonly state: AgentState) {}

  get clientCount(): number {
    return this.clients.size;
  }

  snapshot(): Snapshot {
    return {
      agents: [...this.state.agents.values()],
      sessions: this.state.sessions(),
      capabilities: this.capabilities,
      serverTime: new Date().toISOString(),
    };
  }

  add(response: ServerResponse): void {
    response.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    response.write(`retry: ${SSE_RETRY_MS}\n\n`);
    const snapshot: SnapshotMessage = {
      kind: ServerMessageKind.Snapshot,
      seq: this.sequence,
      data: this.snapshot(),
    };
    this.send(response, snapshot);
    this.clients.add(response);
    response.on('close', () => {
      this.clients.delete(response);
    });
  }

  publish(changes: Changes): void {
    for (const id of changes.upsert) {
      this.dirty.add(id);
      this.removed.delete(id);
    }
    for (const id of changes.removed) {
      this.removed.add(id);
      this.dirty.delete(id);
    }
    const hasPending = this.dirty.size > 0 || this.removed.size > 0;
    if (hasPending && !this.flushTimer) {
      this.flushTimer = setTimeout(() => this.flush(), FLUSH_INTERVAL_MS);
    }
  }

  heartbeat(): void {
    for (const client of [...this.clients]) {
      client.write(': ping\n\n');
      this.dropIfBehind(client);
    }
  }

  close(): void {
    clearTimeout(this.flushTimer);
    for (const client of this.clients) {
      client.end();
    }
    this.clients.clear();
  }

  private flush(): void {
    this.flushTimer = undefined;
    if (this.clients.size === 0) {
      this.dirty.clear();
      this.removed.clear();
      return;
    }
    const upsert = [...this.dirty]
      .map((id) => this.state.agents.get(id))
      .filter((agent): agent is Agent => agent !== undefined);
    const patch: PatchMessage = {
      kind: ServerMessageKind.Patch,
      seq: ++this.sequence,
      upsert,
      sessions: this.state.sessions(),
      removed: [...this.removed],
    };
    this.dirty.clear();
    this.removed.clear();
    for (const client of [...this.clients]) {
      this.send(client, patch);
      this.dropIfBehind(client);
    }
  }

  private send(response: ServerResponse, message: ServerMessage): void {
    response.write(`data: ${JSON.stringify(message)}\n\n`);
  }

  /** A client whose socket buffer keeps growing is not reading; drop it instead of buffering without bound. */
  private dropIfBehind(response: ServerResponse): void {
    if (response.writableLength > MAX_CLIENT_BUFFER_BYTES) {
      this.clients.delete(response);
      response.destroy();
    }
  }
}

export enum Provider {
  Copilot = 'copilot',
  Droid = 'droid',
  Gemini = 'gemini',
  Codex = 'codex',
  Agy = 'agy',
}

export enum AgentStatus {
  Working = 'working',
  Thinking = 'thinking',
  Waiting = 'waiting',
  Attention = 'attention',
  Idle = 'idle',
  Completed = 'completed',
  Failed = 'failed',
  Disconnected = 'disconnected',
}

export enum EventType {
  Started = 'agent.started',
  Activity = 'agent.activity',
  Thinking = 'agent.thinking',
  Waiting = 'agent.waiting',
  Attention = 'agent.attention',
  AttentionCleared = 'agent.attention_cleared',
  Idle = 'agent.idle',
  Completed = 'agent.completed',
  Failed = 'agent.failed',
  Disconnected = 'agent.disconnected',
}

/** What the CLI says it needs from the user. Unknown kinds are preserved as Other. */
export enum AttentionKind {
  PermissionPrompt = 'permission_prompt',
  ElicitationDialog = 'elicitation_dialog',
  AskUser = 'ask_user',
  Other = 'other',
}

export enum ServerMessageKind {
  Snapshot = 'snapshot',
  Patch = 'patch',
}

export enum ConnectionState {
  Connecting = 'connecting',
  Live = 'live',
  Reconnecting = 'reconnecting',
}

export enum ProviderFilter {
  All = 'all',
  Copilot = 'copilot',
  Droid = 'droid',
  Gemini = 'gemini',
  Codex = 'codex',
  Agy = 'agy',
}

/** Provider-independent event produced by an adapter from one hook payload. */
export interface AgentEvent {
  /** Stable de-duplication key derived from the raw payload (not random). */
  eventId: string;
  provider: Provider;
  sessionId: string;
  /** Unique within provider. Never a display name. */
  agentId: string;
  /** Only set when the CLI payload carried an explicit parent identifier. */
  parentAgentId?: string;
  invocationId?: string;
  type: EventType;
  /** ISO-8601, from the CLI event time when available. */
  timestamp: string;
  task?: string;
  /** The CLI's own title for a root session (the one shown in the terminal tab). */
  title?: string;
  activity?: string;
  /** Redacted, clipped specifics behind `activity`, such as the shell command. Never file contents. */
  activityDetail?: string;
  /** Human-readable name (agent type / folder). Never used as identity. */
  name?: string;
  cwd?: string;
  /** What the user is being asked, when the CLI exposes it. */
  attention?: AttentionRequest;
  /** The CLI reported this agent as a child but gave no parent identifier. */
  linkUnknown?: boolean;
  /** Transcript the collector may read for a task label. */
  transcriptPath?: string;
  /** PostToolUse of a delegation call: closes the matching open delegation. */
  closesInvocation?: boolean;
  /** The CLI session itself ended. */
  sessionEnded?: boolean;
}

export interface AttentionRequest {
  kind: AttentionKind;
  message?: string;
}

export interface ActiveAttention extends AttentionRequest {
  since: string;
}

export interface RecentEvent {
  at: string;
  type: EventType;
  text: string;
  /** What was actually run or touched (command, file name, URL host and path). Redacted and clipped by the server. */
  detail?: string;
}

export interface Agent {
  /** `${provider}:${rawId}` */
  id: string;
  rawId: string;
  sessionId: string;
  provider: Provider;
  parentId?: string;
  children: string[];
  /** No explicit parent evidence exists and this is not a session root. */
  unlinked: boolean;
  /** Top-level agent of a CLI session. */
  isRoot: boolean;
  /** Named as a parent by a child's event but not yet observed itself, so nothing is known about its state. */
  placeholder: boolean;
  name: string;
  task: string;
  /** Session title from the CLI itself. Roots only, and absent until the CLI has named the session. */
  title?: string;
  currentActivity: string;
  status: AgentStatus;
  attention?: ActiveAttention;
  startedAt: string;
  updatedAt: string;
  /**
   * ISO time of the newest event seen from this agent, plus its live descendants while it is Waiting.
   * Never moves backwards. Absent until the first event.
   */
  lastSignalAt?: string;
  endedAt?: string;
  cwd?: string;
  recent: RecentEvent[];
}

export interface SessionInfo {
  /** `${provider}:${sessionId}` */
  id: string;
  provider: Provider;
  sessionId: string;
  cwd?: string;
  rootAgentId: string;
  startedAt: string;
  updatedAt: string;
  ended: boolean;
}

export interface ProviderCapability {
  installed: boolean;
  attention: boolean;
  notes: string[];
}

export type Capabilities = Partial<Record<Provider, ProviderCapability>>;

export interface Snapshot {
  agents: Agent[];
  sessions: SessionInfo[];
  capabilities: Capabilities;
  serverTime: string;
}

export interface SnapshotMessage {
  kind: ServerMessageKind.Snapshot;
  seq: number;
  data: Snapshot;
}

export interface PatchMessage {
  kind: ServerMessageKind.Patch;
  seq: number;
  upsert: Agent[];
  sessions: SessionInfo[];
  removed: string[];
}

export type ServerMessage = SnapshotMessage | PatchMessage;

export const FINISHED_STATUSES: ReadonlySet<AgentStatus> = new Set([
  AgentStatus.Completed,
  AgentStatus.Failed,
]);

export function agentKey(provider: Provider, rawId: string): string {
  return `${provider}:${rawId}`;
}

export function isFinished(status: AgentStatus): boolean {
  return FINISHED_STATUSES.has(status);
}

export function isLive(status: AgentStatus): boolean {
  return !isFinished(status) && status !== AgentStatus.Disconnected;
}

import {
  ConnectionState,
  ProviderFilter,
  ServerMessageKind,
  type ServerMessage,
} from '@office/shared';
import { create } from 'zustand';
import { canDismissAgent, hasLiveAgent } from '../lib/officeLayout';
import { applyMessage, type LiveData } from './reducer';

const MAX_BUFFERED_MESSAGES = 500;

interface UiState extends LiveData {
  connection: ConnectionState;
  paused: boolean;
  bufferedWhilePaused: ServerMessage[];
  collapsed: Record<string, true>;
  selectedId: string | undefined;
  hideCompleted: boolean;
  providerFilter: ProviderFilter;
  sessionFilter: string | undefined;
  /** Root agent ids the user cleared from the view. Client-side only; the server is not told. */
  dismissed: Record<string, true>;
  /** Incremented whenever the canvas should re-fit itself. */
  fitRequest: number;

  receive(message: ServerMessage): void;
  setConnection(connection: ConnectionState): void;
  setPaused(paused: boolean): void;
  toggleCollapse(agentId: string): void;
  collapseAll(agentIds: string[]): void;
  expandAll(): void;
  select(agentId: string | undefined): void;
  setHideCompleted(hide: boolean): void;
  setProviderFilter(filter: ProviderFilter): void;
  setSessionFilter(sessionRootId: string | undefined): void;
  dismissSession(rootAgentId: string): void;
  /** Dismiss one finished or disconnected agent (and its subtree). No-op while it or a descendant is live. */
  dismissAgent(agentId: string): void;
  requestFit(): void;
}

export { applyMessage } from './reducer';

/** Drops dismissals for agents (or their subtrees) that are live again, so they reappear when they report. */
function withoutRevived(live: LiveData, dismissed: Record<string, true>): Record<string, true> {
  const kept: Record<string, true> = {};
  for (const id of Object.keys(dismissed)) {
    if (!hasLiveAgent(live.agents, id)) {
      kept[id] = true;
    }
  }
  return Object.keys(kept).length === Object.keys(dismissed).length ? dismissed : kept;
}

/** Single zustand store holding live agent data and UI state (filters, selection, pause buffer). */
export const useStore = create<UiState>((set, get) => {
  const requestFit = (): number => get().fitRequest + 1;

  return {
    agents: {},
    sessions: [],
    capabilities: {},
    connection: ConnectionState.Connecting,
    paused: false,
    bufferedWhilePaused: [],
    collapsed: {},
    selectedId: undefined,
    hideCompleted: false,
    providerFilter: ProviderFilter.All,
    sessionFilter: undefined,
    dismissed: {},
    fitRequest: 0,

    receive(message) {
      const state = get();
      const isPatch = message.kind === ServerMessageKind.Patch;
      // A snapshot always applies, even while paused, so resuming never shows stale rows after a reconnect.
      if (state.paused && isPatch) {
        set({
          bufferedWhilePaused: [...state.bufferedWhilePaused, message].slice(
            -MAX_BUFFERED_MESSAGES,
          ),
        });
        return;
      }
      // A snapshot supersedes anything buffered while paused; replaying old patches would resurrect stale state.
      const next = applyMessage(state, message);
      set({
        ...next,
        dismissed: withoutRevived(next, state.dismissed),
        ...(isPatch ? {} : { bufferedWhilePaused: [] }),
      });
    },

    setConnection(connection) {
      set({ connection });
    },

    setPaused(paused) {
      if (paused) {
        set({ paused });
        return;
      }
      const state = get();
      const caughtUp = state.bufferedWhilePaused.reduce<LiveData>(applyMessage, state);
      set({
        ...caughtUp,
        dismissed: withoutRevived(caughtUp, state.dismissed),
        paused: false,
        bufferedWhilePaused: [],
      });
    },

    toggleCollapse(agentId) {
      const collapsed = { ...get().collapsed };
      if (collapsed[agentId]) {
        delete collapsed[agentId];
      } else {
        collapsed[agentId] = true;
      }
      set({ collapsed, fitRequest: requestFit() });
    },

    collapseAll(agentIds) {
      const collapsed: Record<string, true> = {};
      for (const id of agentIds) {
        collapsed[id] = true;
      }
      set({ collapsed, fitRequest: requestFit() });
    },

    expandAll() {
      set({ collapsed: {}, fitRequest: requestFit() });
    },

    select(selectedId) {
      set({ selectedId });
    },

    setHideCompleted(hideCompleted) {
      set({ hideCompleted, fitRequest: requestFit() });
    },

    setProviderFilter(providerFilter) {
      set({ providerFilter, fitRequest: requestFit() });
    },

    setSessionFilter(sessionFilter) {
      set({ sessionFilter, fitRequest: requestFit() });
    },

    dismissSession(rootAgentId) {
      const state = get();
      set({
        dismissed: { ...state.dismissed, [rootAgentId]: true },
        sessionFilter: state.sessionFilter === rootAgentId ? undefined : state.sessionFilter,
        selectedId: undefined,
        fitRequest: requestFit(),
      });
    },

    dismissAgent(agentId) {
      if (canDismissAgent(get().agents, agentId)) {
        get().dismissSession(agentId);
      }
    },

    requestFit() {
      set({ fitRequest: requestFit() });
    },
  };
});

import { ConnectionState, type ServerMessage } from '@office/shared';
import { useEffect } from 'react';
import { useStore } from '../store';

const REOPEN_DELAY_MS = 2000;
const STREAM_URL = '/events';

/**
 * Keeps one EventSource open. The browser retries by itself; if it gives up (CLOSED) we reopen it.
 * Every (re)connection starts with a full snapshot from the server, so no events are replayed or missed.
 */
export const useStream = (): void => {
  useEffect(() => {
    const { receive, setConnection } = useStore.getState();
    let source: EventSource | undefined;
    let reopenTimer: ReturnType<typeof setTimeout> | undefined;
    let disposed = false;

    const open = (): void => {
      source = new EventSource(STREAM_URL);
      source.onopen = () => setConnection(ConnectionState.Live);
      source.onmessage = (event: MessageEvent<string>) => {
        try {
          receive(JSON.parse(event.data) as ServerMessage);
          setConnection(ConnectionState.Live);
        } catch {
          // A malformed frame is ignored; the next snapshot repairs any gap.
        }
      };
      source.onerror = () => {
        setConnection(ConnectionState.Reconnecting);
        if (source?.readyState === EventSource.CLOSED && !disposed) {
          reopenTimer = setTimeout(open, REOPEN_DELAY_MS);
        }
      };
    };

    open();
    return () => {
      disposed = true;
      clearTimeout(reopenTimer);
      source?.close();
    };
  }, []);
};

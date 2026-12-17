const SECOND_MS = 1000;
const MINUTE_SECONDS = 60;
const HOUR_MINUTES = 60;
const TWO_DAYS_HOURS = 48;
const DAY_HOURS = 24;
const JUST_NOW_SECONDS = 5;
const SHORT_ID_LENGTH = 8;

/** Relative age of an ISO timestamp: "just now", "5s ago", "3m ago", "2h ago", "3d ago". */
export function timeAgo(iso: string, now: number = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / SECOND_MS));
  if (seconds < JUST_NOW_SECONDS) {
    return 'just now';
  }
  if (seconds < MINUTE_SECONDS) {
    return `${seconds}s ago`;
  }
  const minutes = Math.round(seconds / MINUTE_SECONDS);
  if (minutes < HOUR_MINUTES) {
    return `${minutes}m ago`;
  }
  const hours = Math.round(minutes / HOUR_MINUTES);
  if (hours < TWO_DAYS_HOURS) {
    return `${hours}h ago`;
  }
  return `${Math.round(hours / DAY_HOURS)}d ago`;
}

/** Last path segment of a working directory; empty when no directory is known. */
export function folderName(cwd: string | undefined): string {
  if (!cwd) {
    return '';
  }
  const trimmed = cwd.replace(/[\\/]+$/, '');
  return trimmed.split(/[\\/]/).pop() || cwd;
}

/** First characters of an id, for compact display. */
export function shortId(rawId: string): string {
  return rawId.slice(0, SHORT_ID_LENGTH);
}

/** Local wall-clock time of an ISO timestamp, with seconds. */
export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/** Zero-padded HH:MM:SS. */
export function formatClock(date: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

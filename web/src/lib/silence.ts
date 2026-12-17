const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;

/** Silence shorter than this is normal (Copilot emits nothing while a tool runs). */
export const SILENCE_THRESHOLD_MS = 2 * MINUTE_MS;

/** Compact duration: "2m", "1h 5m". Floors to whole minutes. */
export function formatSilence(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / MINUTE_MS));
  if (minutes < HOUR_MINUTES) {
    return `${minutes}m`;
  }
  const rest = minutes % HOUR_MINUTES;
  return rest === 0
    ? `${Math.floor(minutes / HOUR_MINUTES)}h`
    : `${Math.floor(minutes / HOUR_MINUTES)}h ${rest}m`;
}

/** Elapsed ms since lastSignalAt, or undefined when absent/invalid. Clamped at 0 for clock skew. */
export function silenceMs(lastSignalAt: string | undefined, now: number): number | undefined {
  if (!lastSignalAt) {
    return undefined;
  }
  const at = Date.parse(lastSignalAt);
  return Number.isNaN(at) ? undefined : Math.max(0, now - at);
}

/** "Xm without events" once silence passes the threshold, else undefined. */
export function silenceLabel(
  lastSignalAt: string | undefined,
  now: number,
  thresholdMs: number = SILENCE_THRESHOLD_MS,
): string | undefined {
  const ms = silenceMs(lastSignalAt, now);
  return ms !== undefined && ms >= thresholdMs ? `${formatSilence(ms)} without events` : undefined;
}

/** Activity text the server sets when a session ended without an end signal. */
export const SESSION_CLOSED_ACTIVITY = 'Session closed (no end signal)';

/** Text for a Disconnected agent's detail panel. */
export function disconnectedNote(
  lastSignalAt: string | undefined,
  now: number,
  isCopilot: boolean,
  currentActivity?: string,
): string {
  if (currentActivity === SESSION_CLOSED_ACTIVITY) {
    return 'No end signal was received. The CLI was probably closed (Droid does not send one for Ctrl+C); it will return if it reports again.';
  }
  const ms = silenceMs(lastSignalAt, now);
  const subject = isCopilot
    ? 'Copilot sends none while a tool runs'
    : 'The CLI may send none while a tool runs';
  const lead = ms === undefined ? 'No recent events.' : `No events for ${formatSilence(ms)}.`;
  return `${lead} ${subject}; it may still be working, or it may have crashed.`;
}

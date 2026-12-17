import { Check, Copy, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactElement } from 'react';

type Platform = 'bash' | 'powershell';

interface Props {
  onClose: () => void;
  /** Overrides the page origin (tests). */
  origin?: string;
}

const TABS: { id: Platform; label: string }[] = [
  { id: 'bash', label: 'macOS / Linux / WSL' },
  { id: 'powershell', label: 'Windows PowerShell' },
];

/**
 * Builds the install command for a platform. One paste prints the office token and uses it. The token is read
 * from the token file on the machine where the command runs; it is never embedded in the page.
 */
export const buildCommand = (platform: Platform, origin: string): string =>
  platform === 'bash'
    ? `T=$(cat ~/.agents-office/token); echo "Office token: $T"\ncurl -fsSL ${origin}/collector/cli.mjs -o /tmp/agents-office-cli.mjs && node /tmp/agents-office-cli.mjs install --url ${origin} --token "$T"`
    : `$t = (Get-Content $HOME\\.agents-office\\token).Trim(); "Office token: $t"\niwr ${origin}/collector/cli.mjs -OutFile $env:TEMP\\agents-office-cli.mjs; node $env:TEMP\\agents-office-cli.mjs install --url ${origin} --token $t`;

/** Modal dialog explaining how to connect a CLI to this office. */
export const ConnectCliPanel = ({ onClose, origin }: Props): ReactElement => {
  const base = origin ?? window.location.origin;
  const [platform, setPlatform] = useState<Platform>('bash');
  const [status, setStatus] = useState('');
  const closeRef = useRef<HTMLButtonElement>(null);
  const command = buildCommand(platform, base);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => previous?.focus?.();
  }, []);

  const copy = async (): Promise<void> => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(command);
      setStatus('Command copied to clipboard');
    } catch {
      setStatus('Copy failed. Select the command and copy it manually.');
    }
  };

  const onKeyDown = (event: React.KeyboardEvent): void => {
    if (event.key === 'Escape') onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
      onKeyDown={onKeyDown}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="connect-cli-title"
        data-testid="connect-cli-panel"
        className="w-full max-w-2xl rounded-2xl border border-ink-700 bg-ink-900 p-5 text-left"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="connect-cli-title" className="text-sm font-bold text-slate-100">
            Connect a CLI
          </h2>
          <button
            ref={closeRef}
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:text-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <X size={16} />
          </button>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          Run this on the machine where your agents run. It installs hooks for Copilot CLI, Droid,
          Gemini CLI, Codex and Antigravity CLI (add{' '}
          <code className="text-sky-300">--only &lt;name&gt;</code> to pick one). Node 22.12+ is
          required on that machine.
        </p>
        <div role="tablist" aria-label="Platform" className="mt-3 flex gap-1">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`connect-tab-${tab.id}`}
              aria-selected={platform === tab.id}
              aria-controls="connect-cli-tabpanel"
              tabIndex={platform === tab.id ? 0 : -1}
              onClick={() => setPlatform(tab.id)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
                  event.preventDefault();
                  const next = platform === 'bash' ? 'powershell' : 'bash';
                  setPlatform(next);
                  document.getElementById(`connect-tab-${next}`)?.focus();
                }
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400 ${
                platform === tab.id
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div
          role="tabpanel"
          id="connect-cli-tabpanel"
          aria-labelledby={`connect-tab-${platform}`}
          className="mt-2"
        >
          <pre
            data-testid="connect-cli-command"
            className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-ink-800 p-3 text-xs text-sky-200"
          >
            <code>{command}</code>
          </pre>
          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={() => void copy()}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              {status.startsWith('Command') ? <Check size={14} /> : <Copy size={14} />}
              Copy command
            </button>
            <span role="status" aria-live="polite" className="text-xs text-slate-400">
              {status}
            </span>
          </div>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-slate-400">
          The command prints your office token and uses it. It reads the token from{' '}
          <code className="text-sky-300">~/.agents-office/token</code> (
          <code className="text-sky-300">%USERPROFILE%\.agents-office\token</code> on Windows) on
          the machine where the dashboard runs. If the dashboard is elsewhere (for example in
          Docker), replace the token lookup with the token itself.
        </p>
      </div>
    </div>
  );
};

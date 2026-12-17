import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConnectCliPanel } from './ConnectCliPanel';

const ORIGIN = 'http://office.test:4000';

describe('ConnectCliPanel', () => {
  afterEach(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
  });

  it('renders a bash command that prints the token and passes it to the installer', () => {
    render(<ConnectCliPanel onClose={() => {}} origin={ORIGIN} />);
    const text = screen.getByTestId('connect-cli-command').textContent ?? '';
    expect(text).toContain('T=$(cat ~/.agents-office/token)');
    expect(text).toContain('echo "Office token: $T"');
    expect(text).toContain(`curl -fsSL ${ORIGIN}/collector/cli.mjs -o /tmp/agents-office-cli.mjs`);
    expect(text).toContain(`install --url ${ORIGIN} --token "$T"`);
    expect(screen.getByText(/Node 22\.12\+/)).toBeTruthy();
  });

  it('defaults to window.location.origin', () => {
    render(<ConnectCliPanel onClose={() => {}} />);
    expect(screen.getByTestId('connect-cli-command').textContent).toContain(
      `${window.location.origin}/collector/cli.mjs`,
    );
  });

  it('switches to a PowerShell command that prints the token and passes it to the installer', () => {
    render(<ConnectCliPanel onClose={() => {}} origin={ORIGIN} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Windows PowerShell' }));
    const text = screen.getByTestId('connect-cli-command').textContent ?? '';
    expect(text).toContain('Get-Content $HOME\\.agents-office\\token');
    expect(text).toContain('"Office token: $t"');
    expect(text).toContain(
      `iwr ${ORIGIN}/collector/cli.mjs -OutFile $env:TEMP\\agents-office-cli.mjs`,
    );
    expect(text).toContain(`install --url ${ORIGIN} --token $t`);
  });

  it('copies the command and announces it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    render(<ConnectCliPanel onClose={() => {}} origin={ORIGIN} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy command' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('copied'));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining(`--url ${ORIGIN}`));
  });

  it('does not crash when the clipboard API is unavailable or rejects', async () => {
    render(<ConnectCliPanel onClose={() => {}} origin={ORIGIN} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy command' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Copy failed'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Copy command' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Copy failed'));
  });

  it('never embeds a literal token in the command', () => {
    const { container } = render(<ConnectCliPanel onClose={() => {}} origin={ORIGIN} />);
    expect(container.textContent).not.toMatch(/--token (?!"\$T"|\$t)/);
  });

  it('closes on Escape and the close button', () => {
    const onClose = vi.fn();
    render(<ConnectCliPanel onClose={onClose} origin={ORIGIN} />);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('has no axe violations', async () => {
    const { container } = render(<ConnectCliPanel onClose={() => {}} origin={ORIGIN} />);
    const results = await axe(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});

import { ProviderFilter } from '@office/shared';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../store';
import { Toolbar } from './Toolbar';
import { makeAgent, makeSession } from './fixtures';

const patch = { kind: 'patch', seq: 1, upsert: [], sessions: [], removed: [] } as never;

describe('Toolbar', () => {
  beforeEach(() => {
    useStore.setState({
      agents: {},
      sessions: [],
      paused: false,
      bufferedWhilePaused: [],
      hideCompleted: false,
      providerFilter: ProviderFilter.All,
      sessionFilter: undefined,
      dismissed: {},
      collapsed: {},
      fitRequest: 0,
    });
  });

  it('toggles pause and shows buffered count', () => {
    render(<Toolbar />);
    const pause = screen.getByRole('button', { name: 'Pause updates' });
    expect(pause.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(pause);
    expect(useStore.getState().paused).toBe(true);
    act(() => useStore.setState({ bufferedWhilePaused: [patch, patch] }));
    const resume = screen.getByRole('button', { name: 'Resume (2)' });
    expect(resume.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(resume);
    expect(useStore.getState().paused).toBe(false);
  });

  it('fit, hide completed, expand and collapse dispatch actions', () => {
    const r = makeAgent('r', { children: ['c'] });
    const c = makeAgent('c', { parentId: 'r', isRoot: false });
    useStore.setState({ agents: { r, c } });
    render(<Toolbar />);
    fireEvent.click(screen.getByRole('button', { name: 'Fit to screen' }));
    expect(useStore.getState().fitRequest).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Hide completed' }));
    expect(useStore.getState().hideCompleted).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }));
    expect(useStore.getState().collapsed).toEqual({ r: true });
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(useStore.getState().collapsed).toEqual({});
  });

  it('provider select lists present providers and sets the filter', () => {
    const r = makeAgent('r');
    useStore.setState({ agents: { r }, sessions: [makeSession(r)] });
    render(<Toolbar />);
    expect(screen.getByRole('option', { name: 'Factory Droid' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Provider'), { target: { value: 'droid' } });
    expect(useStore.getState().providerFilter).toBe('droid');
  });

  it('keeps a selected provider option even if none present', () => {
    useStore.setState({ providerFilter: 'codex' as ProviderFilter });
    render(<Toolbar />);
    expect(screen.getByRole('option', { name: 'Codex CLI' })).toBeTruthy();
  });

  it('session select sets and clears the session filter', () => {
    const r = makeAgent('r');
    useStore.setState({ agents: { r } });
    render(<Toolbar />);
    const select = screen.getByLabelText('Session');
    fireEvent.change(select, { target: { value: 'r' } });
    expect(useStore.getState().sessionFilter).toBe('r');
    fireEvent.change(select, { target: { value: '' } });
    expect(useStore.getState().sessionFilter).toBeUndefined();
  });
});

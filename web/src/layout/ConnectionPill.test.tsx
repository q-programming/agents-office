import { ConnectionState } from '@office/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useStore } from '../store';
import { ConnectionPill } from './ConnectionPill';

describe('ConnectionPill', () => {
  it.each([
    [ConnectionState.Live, 'Live', 'emerald'],
    [ConnectionState.Connecting, 'Connecting', 'amber'],
    [ConnectionState.Reconnecting, 'Reconnecting', 'amber'],
  ])('renders %s', (state, label, tone) => {
    useStore.setState({ connection: state });
    render(<ConnectionPill />);
    const pill = screen.getByTestId('connection-pill');
    expect(pill.textContent).toContain(label);
    expect(pill.className).toContain(tone);
  });
});

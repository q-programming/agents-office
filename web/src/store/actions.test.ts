import { ConnectionState, ProviderFilter } from '@office/shared';
import { beforeEach, describe, expect, it } from 'vitest';
import { useStore } from './index';

describe('store UI actions', () => {
  beforeEach(() => {
    useStore.setState({
      collapsed: {},
      selectedId: undefined,
      hideCompleted: false,
      providerFilter: ProviderFilter.All,
      sessionFilter: undefined,
      dismissed: {},
      fitRequest: 0,
    });
  });

  it('toggleCollapse toggles and requests fit each time', () => {
    useStore.getState().toggleCollapse('a');
    expect(useStore.getState().collapsed).toEqual({ a: true });
    useStore.getState().toggleCollapse('a');
    expect(useStore.getState().collapsed).toEqual({});
    expect(useStore.getState().fitRequest).toBe(2);
  });

  it('collapseAll replaces and expandAll clears; empty list is fine', () => {
    useStore.getState().collapseAll(['a', 'b']);
    expect(useStore.getState().collapsed).toEqual({ a: true, b: true });
    useStore.getState().collapseAll([]);
    expect(useStore.getState().collapsed).toEqual({});
    useStore.getState().collapseAll(['a']);
    useStore.getState().expandAll();
    expect(useStore.getState().collapsed).toEqual({});
  });

  it('select, filters and connection setters update state', () => {
    const s = useStore.getState();
    s.select('x');
    s.setHideCompleted(true);
    s.setProviderFilter('droid' as ProviderFilter);
    s.setSessionFilter('r');
    s.setConnection(ConnectionState.Reconnecting);
    const n = useStore.getState();
    expect(n).toMatchObject({
      selectedId: 'x',
      hideCompleted: true,
      providerFilter: 'droid',
      sessionFilter: 'r',
      connection: ConnectionState.Reconnecting,
    });
    expect(n.fitRequest).toBe(3);
    n.select(undefined);
    expect(useStore.getState().selectedId).toBeUndefined();
  });

  it('dismissSession clears matching session filter only', () => {
    useStore.setState({ sessionFilter: 'r', selectedId: 'r' });
    useStore.getState().dismissSession('r');
    expect(useStore.getState()).toMatchObject({ sessionFilter: undefined, selectedId: undefined });
    useStore.setState({ sessionFilter: 'other' });
    useStore.getState().dismissSession('r');
    expect(useStore.getState().sessionFilter).toBe('other');
  });

  it('requestFit increments', () => {
    useStore.getState().requestFit();
    expect(useStore.getState().fitRequest).toBe(1);
  });
});

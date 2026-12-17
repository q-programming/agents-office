import { describe, expect, it } from 'vitest';
import { branchPath, buildEdges, FINISHED_EDGE_COLOR, LIVE_EDGE_COLOR } from './edges';

describe('buildEdges', () => {
  const input = [
    { id: 'a', source: 'p', target: 'x', live: true },
    { id: 'b', source: 'p', target: 'y', live: false },
    { id: 'c', source: 'p', target: 'z', live: true },
  ];

  it('gives live edges higher zIndex and renders them after finished ones', () => {
    const out = buildEdges(input);
    expect(out.map((e) => e.id)).toEqual(['b', 'a', 'c']);
    const finished = out.find((e) => e.id === 'b')!;
    for (const id of ['a', 'c']) {
      expect(out.find((e) => e.id === id)!.zIndex).toBeGreaterThan(finished.zIndex!);
    }
  });

  it('keeps finished branch solid grey and live dashed blue', () => {
    const out = buildEdges(input);
    expect(out.find((e) => e.id === 'b')).toMatchObject({
      className: undefined,
      style: { stroke: FINISHED_EDGE_COLOR },
    });
    expect(out.find((e) => e.id === 'a')).toMatchObject({
      className: 'edge-live',
      style: { stroke: LIVE_EDGE_COLOR },
    });
  });

  it('handles empty input', () => {
    expect(buildEdges([])).toEqual([]);
  });
});

describe('branch edges (shared trunk)', () => {
  const centers: Record<string, number> = { x: 100, y: 300, z: 500, p: 300 };
  const cx = (id: string) => centers[id];

  it('uses branch type only for finished edges with a live sibling', () => {
    const out = buildEdges(
      [
        { id: 'a', source: 'p', target: 'x', live: true },
        { id: 'b', source: 'p', target: 'y', live: false },
        { id: 'o', source: 'q', target: 'z', live: false },
      ],
      cx,
    );
    expect(out.find((e) => e.id === 'b')).toMatchObject({
      type: 'branch',
      data: { liveTargetXs: [100] },
    });
    expect(out.find((e) => e.id === 'o')?.type).toBe('smoothstep');
    expect(out.find((e) => e.id === 'a')?.type).toBe('smoothstep');
  });

  it('draws only the vertical drop when the live sibling covers the horizontal run', () => {
    expect(branchPath(300, 0, 100, 100, [100])).toBe('M 100 50 V 100');
    expect(branchPath(300, 0, 300, 100, [100])).toBe('M 300 50 V 100');
  });

  it('draws the horizontal run beyond the live sibling on the same side', () => {
    expect(branchPath(300, 0, 500, 100, [400])).toBe('M 400 50 H 495 Q 500 50 500 55 V 100');
  });

  it('ignores live siblings on the opposite side (no trunk-side overlap on the run)', () => {
    expect(branchPath(300, 0, 500, 100, [100])).toBe('M 300 50 H 495 Q 500 50 500 55 V 100');
  });
});

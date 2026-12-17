import type { ReactElement } from 'react';
import type { Pose } from './pose';

interface EyesProps {
  pose: Pose;
  glow: string;
}

/** Every expression is carried by the eyes alone. There is no mouth. */
export const Eyes = ({ pose, glow }: EyesProps): ReactElement => {
  const stroke = { stroke: glow, strokeWidth: 3.2, strokeLinecap: 'round' as const, fill: 'none' };
  if (pose.sleeping) {
    return (
      <g {...stroke}>
        <path d="M31 36q4 4 8 0" />
        <path d="M51 36q4 4 8 0" />
      </g>
    );
  }
  if (pose.done) {
    return (
      <g {...stroke}>
        <path d="M30.5 38q4.5 -7 9 0" />
        <path d="M50.5 38q4.5 -7 9 0" />
      </g>
    );
  }
  if (pose.failed) {
    return (
      <g>
        <g {...stroke}>
          <path d="M29 36.5l10 -3.5" />
          <path d="M61 36.5l-10 -3.5" />
        </g>
        <rect x="30.5" y="38" width="7" height="6.5" rx="2.2" fill={glow} />
        <rect x="52.5" y="38" width="7" height="6.5" rx="2.2" fill={glow} />
        <path d="M56.5 45q1.8 3.2 0 5.2q-1.8 -2 0 -5.2z" fill="#93c5fd" />
      </g>
    );
  }
  if (pose.greyed) {
    return (
      <g {...stroke} opacity=".7">
        <path d="M30 37h9" />
        <path d="M51 37h9" />
      </g>
    );
  }
  const lookX = pose.thinking ? 3 : 0;
  const lookY = pose.thinking ? -3 : pose.typing ? 1.5 : 0;
  const grow = pose.alert ? 1.25 : 1;
  const width = 7.2 * grow;
  const height = 9.2 * grow;
  return (
    <g transform={`translate(${lookX} ${lookY})`}>
      <g className={pose.watching ? 'anim-scan' : ''}>
        <g fill={glow} className="anim-blink">
          <rect x={35 - width / 2} y={37 - height / 2} width={width} height={height} rx={2.4} />
          <rect x={55 - width / 2} y={37 - height / 2} width={width} height={height} rx={2.4} />
        </g>
      </g>
    </g>
  );
};

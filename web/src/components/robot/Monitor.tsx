import type { ReactElement } from 'react';
import type { Pose } from './pose';
import { ScreenContent } from './ScreenContent';

/** Desk monitor whose screen mirrors the pose. */
export const Monitor = ({ pose }: { pose: Pose }): ReactElement => {
  return (
    <g transform="scale(.82) translate(8 8)">
      <rect
        x="72"
        y="46"
        width="34"
        height="27"
        rx="4"
        fill="#0f172a"
        stroke="#334155"
        strokeWidth="2"
      />
      <rect
        x="75.5"
        y="49.5"
        width="27"
        height="20"
        rx="2"
        fill={pose.greyed ? '#1e293b' : '#0b2a3a'}
      />
      <ScreenContent pose={pose} />
      <rect x="86" y="73" width="8" height="9" fill="#334155" />
    </g>
  );
};

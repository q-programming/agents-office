import type { ReactElement } from 'react';

/** Keyboard in front of the robot. */
export const Keyboard = (): ReactElement => {
  return (
    <g>
      <rect x="14" y="84" width="62" height="6.5" rx="2.5" fill="#334155" />
      <rect x="14" y="84" width="62" height="2.2" rx="1.1" fill="#475569" />
      <g fill="#94a3b8" opacity=".75">
        <rect x="18" y="87" width="6" height="2" rx=".8" />
        <rect x="26" y="87" width="6" height="2" rx=".8" />
        <rect x="34" y="87" width="6" height="2" rx=".8" />
        <rect x="42" y="87" width="6" height="2" rx=".8" />
        <rect x="50" y="87" width="6" height="2" rx=".8" />
        <rect x="58" y="87" width="6" height="2" rx=".8" />
        <rect x="66" y="87" width="6" height="2" rx=".8" />
      </g>
    </g>
  );
};

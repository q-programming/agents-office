import type { ReactElement } from 'react';
import { SHELL_DARK, SHELL_LIGHT } from './palette';
import type { Pose } from './pose';

/** Both arms come down from the shoulders to the keyboard. While typing, the hands tap alternately. */
export const Arms = ({ pose }: { pose: Pose }): ReactElement => {
  const leftClass = pose.typing ? 'anim-type-l' : '';
  const rightClass = pose.typing ? 'anim-type-r' : '';
  return (
    <g>
      <g fill="url(#arm)" stroke={SHELL_DARK} strokeWidth=".8">
        <path d="M30 62q-7 4 -6 12q1 6 6 8l5 -3q-3 -3 -3 -8q0 -4 3 -6z" />
        <path d="M60 62q7 4 6 12q-1 6 -6 8l-5 -3q3 -3 3 -8q0 -4 -3 -6z" />
      </g>
      <rect
        className={leftClass}
        x="25"
        y="78"
        width="13"
        height="7"
        rx="3.5"
        fill={SHELL_LIGHT}
        stroke={SHELL_DARK}
        strokeWidth=".8"
      />
      <rect
        className={rightClass}
        x="52"
        y="78"
        width="13"
        height="7"
        rx="3.5"
        fill={SHELL_LIGHT}
        stroke={SHELL_DARK}
        strokeWidth=".8"
      />
    </g>
  );
};

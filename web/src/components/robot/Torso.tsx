import type { ReactElement } from 'react';
import { SHELL_DARK } from './palette';
import type { Pose } from './pose';

export const Torso = ({ pose }: { pose: Pose }): ReactElement => {
  const shell = pose.greyed ? 'url(#shell-off)' : 'url(#shell)';
  return (
    <g>
      <rect x="38" y="54" width="14" height="6" rx="2" fill={SHELL_DARK} />
      <path d="M28 64q0 -8 17 -8t17 8q0 14 -17 14t-17 -14z" fill={shell} />
      <path
        d="M32 69q6 3 13 3t13 -3"
        stroke={SHELL_DARK}
        strokeWidth="1.4"
        fill="none"
        strokeLinecap="round"
      />
    </g>
  );
};

import type { ReactElement } from 'react';
import { Eyes } from './Eyes';
import { SHELL_DARK, SHELL_MID, VISOR_OFF } from './palette';
import type { Pose } from './pose';

/** Robot head: antenna, ears, shell, visor and eyes. */
export const Head = ({
  pose,
  glow,
  accent,
}: {
  pose: Pose;
  glow: string;
  accent: string;
}): ReactElement => {
  const shell = pose.greyed ? 'url(#shell-off)' : 'url(#shell)';
  return (
    <g>
      <rect x="37" y="11" width="16" height="6" rx="3" fill={SHELL_MID} />
      <rect
        x="39"
        y="12"
        width="12"
        height="2"
        rx="1"
        fill={accent}
        opacity={pose.greyed ? 0.3 : 0.9}
      />
      <rect x="15" y="29" width="8" height="16" rx="4" fill={SHELL_DARK} />
      <rect x="67" y="29" width="8" height="16" rx="4" fill={SHELL_DARK} />
      <rect x="19" y="16" width="52" height="40" rx="16" fill={shell} />
      <rect
        x="24"
        y="22"
        width="42"
        height="28"
        rx="11"
        fill={pose.greyed ? VISOR_OFF : 'url(#visor-sheen)'}
      />
      <Eyes pose={pose} glow={glow} />
    </g>
  );
};

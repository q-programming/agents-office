import type { ReactElement } from 'react';
import { Arms } from './Arms';
import { Head } from './Head';
import type { Pose } from './pose';
import { Torso } from './Torso';

/** Torso, arms and head; bobs gently unless the pose is resting. */
export const Figure = ({
  pose,
  glow,
  accent,
}: {
  pose: Pose;
  glow: string;
  accent: string;
}): ReactElement => {
  return (
    <g
      className={pose.resting ? '' : 'anim-bob'}
      style={{ transformOrigin: '45px 70px', filter: pose.greyed ? 'grayscale(1)' : undefined }}
    >
      <Torso pose={pose} />
      <Arms pose={pose} />
      <Head pose={pose} glow={glow} accent={accent} />
    </g>
  );
};

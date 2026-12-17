import { AgentStatus, Provider } from '@office/shared';
import { memo, type ReactElement } from 'react';
import { providerStyle, STATUS_STYLE } from '../../theme';
import { Defs } from './Defs';
import { Desk } from './Desk';
import { Figure } from './Figure';
import { Keyboard } from './Keyboard';
import { Monitor } from './Monitor';
import { Overlay } from './Overlay';
import { glowOf, poseOf } from './pose';

interface RobotProps {
  status: AgentStatus;
  provider: Provider;
  size?: number;
  /** Shifts the blink timing so neighbouring robots do not blink in unison. */
  seed?: number;
  /** Overrides the provider accent color. */
  accent?: string;
}

const DEFAULT_SIZE = 112;
const VIEW_WIDTH = 120;
const VIEW_HEIGHT = 112;
const BLINK_OFFSETS_S: readonly number[] = [0, 1.3, 2.1, 0.7];

/** Plain SVG plus CSS classes (theme/index.css). The pose is a pure function of status, so there is no JS animation loop. */
export const Robot = memo(
  ({
    status,
    provider,
    size = DEFAULT_SIZE,
    seed = 0,
    accent: accentOverride,
  }: RobotProps): ReactElement => {
    const pose = poseOf(status);
    const label = STATUS_STYLE[status].label;
    const accent = accentOverride ?? providerStyle(provider).color;
    const blinkDelay = BLINK_OFFSETS_S[seed % BLINK_OFFSETS_S.length] ?? 0;

    return (
      <svg
        width={size}
        height={(size * VIEW_HEIGHT) / VIEW_WIDTH}
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        role="img"
        aria-label={label}
        style={{ overflow: 'visible', animationDelay: `${blinkDelay}s` }}
      >
        <Defs />
        <Desk />
        <g transform="translate(12 6)">
          <Monitor pose={pose} />
        </g>
        <g transform="translate(5 0)">
          <Figure pose={pose} glow={glowOf(pose)} accent={accent} />
          <Keyboard />
        </g>
        <Overlay pose={pose} />
      </svg>
    );
  },
);
Robot.displayName = 'Robot';

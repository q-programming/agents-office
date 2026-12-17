import { AgentStatus } from '@office/shared';
import { EYE_GLOW, EYE_GLOW_ALERT, EYE_GLOW_DONE, EYE_GLOW_FAILED, EYE_GLOW_OFF } from './palette';

/** Boolean flags describing what the robot is doing, derived from an agent status. */
export interface Pose {
  typing: boolean;
  thinking: boolean;
  watching: boolean;
  sleeping: boolean;
  alert: boolean;
  done: boolean;
  failed: boolean;
  greyed: boolean;
  /** Nothing is happening right now (asleep, finished or offline), so the figure holds still instead of bobbing. */
  resting: boolean;
}

const ACTIVE_STATUSES: ReadonlySet<AgentStatus> = new Set([
  AgentStatus.Working,
  AgentStatus.Thinking,
  AgentStatus.Waiting,
  AgentStatus.Attention,
]);

/** Maps a status to its pose. */
export function poseOf(status: AgentStatus): Pose {
  return {
    typing: status === AgentStatus.Working,
    thinking: status === AgentStatus.Thinking,
    watching: status === AgentStatus.Waiting,
    sleeping: status === AgentStatus.Idle,
    alert: status === AgentStatus.Attention,
    done: status === AgentStatus.Completed,
    failed: status === AgentStatus.Failed,
    greyed: status === AgentStatus.Disconnected,
    resting: !ACTIVE_STATUSES.has(status),
  };
}

/** Eye color for a pose. */
export function glowOf(pose: Pose): string {
  if (pose.greyed) {
    return EYE_GLOW_OFF;
  }
  if (pose.alert) {
    return EYE_GLOW_ALERT;
  }
  if (pose.done) {
    return EYE_GLOW_DONE;
  }
  return pose.failed ? EYE_GLOW_FAILED : EYE_GLOW;
}

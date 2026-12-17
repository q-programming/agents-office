import { AgentStatus } from '@office/shared';
import { describe, expect, it } from 'vitest';
import { EYE_GLOW, EYE_GLOW_ALERT, EYE_GLOW_DONE, EYE_GLOW_FAILED, EYE_GLOW_OFF } from './palette';
import { glowOf, poseOf } from './pose';

describe('poseOf', () => {
  it('sets exactly one expression flag per active status', () => {
    expect(poseOf(AgentStatus.Working)).toMatchObject({
      typing: true,
      thinking: false,
      resting: false,
    });
    expect(poseOf(AgentStatus.Thinking)).toMatchObject({ thinking: true, resting: false });
    expect(poseOf(AgentStatus.Waiting)).toMatchObject({ watching: true, resting: false });
    expect(poseOf(AgentStatus.Attention)).toMatchObject({ alert: true, resting: false });
  });
  it.each([AgentStatus.Idle, AgentStatus.Completed, AgentStatus.Failed, AgentStatus.Disconnected])(
    '%s rests',
    (status) => {
      expect(poseOf(status).resting).toBe(true);
    },
  );
  it('greys out only disconnected agents', () => {
    expect(poseOf(AgentStatus.Disconnected).greyed).toBe(true);
    expect(poseOf(AgentStatus.Working).greyed).toBe(false);
  });
});

describe('glowOf', () => {
  it('picks the eye color for each pose', () => {
    expect(glowOf(poseOf(AgentStatus.Disconnected))).toBe(EYE_GLOW_OFF);
    expect(glowOf(poseOf(AgentStatus.Attention))).toBe(EYE_GLOW_ALERT);
    expect(glowOf(poseOf(AgentStatus.Completed))).toBe(EYE_GLOW_DONE);
    expect(glowOf(poseOf(AgentStatus.Failed))).toBe(EYE_GLOW_FAILED);
    expect(glowOf(poseOf(AgentStatus.Working))).toBe(EYE_GLOW);
  });
});

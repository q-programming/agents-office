import type { ReactElement } from 'react';
import type { Pose } from './pose';

export const ScreenContent = ({ pose }: { pose: Pose }): ReactElement | null => {
  if (pose.typing) {
    return (
      <g fill="#38bdf8" opacity=".9">
        <rect className="anim-dot" x="79" y="54" width="16" height="2.5" rx="1" />
        <rect
          className="anim-dot"
          style={{ animationDelay: '.3s' }}
          x="79"
          y="60"
          width="22"
          height="2.5"
          rx="1"
        />
        <rect
          className="anim-dot"
          style={{ animationDelay: '.6s' }}
          x="79"
          y="66"
          width="11"
          height="2.5"
          rx="1"
        />
      </g>
    );
  }
  if (pose.thinking) {
    return (
      <g fill="#a78bfa" opacity=".85">
        <circle className="anim-dot" cx="85" cy="62" r="2.2" />
        <circle className="anim-dot" style={{ animationDelay: '.25s' }} cx="91" cy="62" r="2.2" />
        <circle className="anim-dot" style={{ animationDelay: '.5s' }} cx="97" cy="62" r="2.2" />
      </g>
    );
  }
  if (pose.done) {
    return (
      <path
        d="M82 62l5 5 10-11"
        stroke="#4ade80"
        strokeWidth="3.5"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  }
  if (pose.failed) {
    return (
      <path d="M84 55l12 12M96 55L84 67" stroke="#f87171" strokeWidth="3.5" strokeLinecap="round" />
    );
  }
  if (pose.alert) {
    return (
      <text x="90" y="68" textAnchor="middle" fontSize="18" fontWeight="800" fill="#fb923c">
        !
      </text>
    );
  }
  if (pose.watching) {
    return (
      <g fill="#facc15" opacity=".9">
        <rect x="80" y="55" width="9" height="6" rx="1.5" />
        <rect x="92" y="55" width="9" height="6" rx="1.5" />
        <rect x="80" y="64" width="9" height="5" rx="1.5" opacity=".5" />
      </g>
    );
  }
  return null;
};

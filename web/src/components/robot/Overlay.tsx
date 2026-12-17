import type { ReactElement } from 'react';
import type { Pose } from './pose';

/** Speech bubble, "zZ" or status badge drawn over the scene for the current pose. */
export const Overlay = ({ pose }: { pose: Pose }): ReactElement | null => {
  if (pose.thinking) {
    return (
      <g>
        <circle className="anim-dot" cx="74" cy="22" r="2" fill="#c4b5fd" />
        <circle
          className="anim-dot"
          style={{ animationDelay: '.2s' }}
          cx="80"
          cy="15"
          r="3"
          fill="#c4b5fd"
        />
        <rect x="80" y="-6" width="34" height="20" rx="10" fill="#ede9fe" />
        <g fill="#7c3aed">
          <circle className="anim-dot" cx="89" cy="4" r="2" />
          <circle className="anim-dot" style={{ animationDelay: '.2s' }} cx="97" cy="4" r="2" />
          <circle className="anim-dot" style={{ animationDelay: '.4s' }} cx="105" cy="4" r="2" />
        </g>
      </g>
    );
  }
  if (pose.sleeping) {
    return (
      <g fill="#94a3b8" fontWeight="700" fontSize="11">
        <text className="anim-zz" x="84" y="30">
          z
        </text>
        <text className="anim-zz" style={{ animationDelay: '.8s' }} x="91" y="20" fontSize="14">
          Z
        </text>
      </g>
    );
  }
  if (pose.alert) {
    return (
      <g>
        <circle cx="14" cy="14" r="11" fill="#f97316" className="animate-pulseRing" />
        <text x="14" y="19" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff">
          !
        </text>
      </g>
    );
  }
  if (pose.done) {
    return (
      <g>
        <circle cx="14" cy="14" r="11" fill="#16a34a" />
        <path
          d="M8.5 14.5l4 4 7-8"
          stroke="#fff"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    );
  }
  if (pose.failed) {
    return (
      <g>
        <circle cx="14" cy="14" r="11" fill="#dc2626" />
        <path d="M14 8v7" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        <circle cx="14" cy="20" r="1.8" fill="#fff" />
      </g>
    );
  }
  return null;
};

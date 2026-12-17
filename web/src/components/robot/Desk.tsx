import type { ReactElement } from 'react';

/** The wooden desk the robot sits at. */
export const Desk = (): ReactElement => {
  return (
    <g>
      <rect x="4" y="82" width="112" height="9" rx="3.5" fill="#8b6a47" />
      <rect x="4" y="82" width="112" height="3" rx="1.5" fill="#b08a5f" />
      <rect x="14" y="91" width="6" height="17" rx="2" fill="#5b4129" />
      <rect x="100" y="91" width="6" height="17" rx="2" fill="#5b4129" />
    </g>
  );
};

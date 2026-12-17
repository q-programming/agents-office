import type { ReactElement } from 'react';
import { SHELL_DARK, SHELL_LIGHT, SHELL_MID, SHELL_OFF, VISOR } from './palette';

/** Shared SVG gradients referenced by id from the figure parts. */
export const Defs = (): ReactElement => {
  return (
    <defs>
      <linearGradient id="shell" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={SHELL_LIGHT} />
        <stop offset="1" stopColor={SHELL_MID} />
      </linearGradient>
      <linearGradient id="shell-off" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#cbd5e1" />
        <stop offset="1" stopColor={SHELL_OFF} />
      </linearGradient>
      <linearGradient id="arm" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor={SHELL_MID} />
        <stop offset="1" stopColor={SHELL_DARK} />
      </linearGradient>
      <radialGradient id="visor-sheen" cx=".3" cy=".2" r=".9">
        <stop offset="0" stopColor="#1e3a5f" />
        <stop offset="1" stopColor={VISOR} />
      </radialGradient>
    </defs>
  );
};

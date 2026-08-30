import type { JSX } from 'react';

interface FreeSpecterOrbProps {
  /** Canvas size in px. Defaults to 220. */
  size?: number;
  /** When true the orb bounces (agent is talking). */
  talking?: boolean;
  /** Extra classes for positioning. */
  className?: string;
}

declare const FreeSpecterOrb: (props: FreeSpecterOrbProps) => JSX.Element;

export default FreeSpecterOrb;

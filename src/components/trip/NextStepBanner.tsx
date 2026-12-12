import { ArrowUp, CornerUpLeft, CornerUpRight, MapPinCheck, Undo2 } from 'lucide-react';

import { formatDistance } from '@/lib/format';
import { maneuverKind, type RouteProgress } from '@/lib/routeMath';
import type { RouteResult } from '@/types/smartpark';

const icons = {
  left: CornerUpLeft,
  right: CornerUpRight,
  straight: ArrowUp,
  uturn: Undo2,
  arrive: MapPinCheck,
} as const;

type Props = {
  route: RouteResult;
  progress: RouteProgress;
  /** True when the distance is measured from a live position. */
  live: boolean;
};

/** The next instruction, large enough to read at a glance. */
export default function NextStepBanner({ route, progress, live }: Props) {
  const { step } = progress;
  if (!step) return null;
  const steps = route.steps ?? [];
  const isLast = progress.stepIndex === steps.length - 1;
  const kind = isLast && maneuverKind(step.maneuver) === 'straight' ? 'arrive' : maneuverKind(step.maneuver);
  const Icon = icons[kind];
  const distance = progress.distanceToNextMeters ?? step.distanceMeters;
  return (
    <section className="sp-banner" aria-label="Next instruction">
      <span className="sp-banner-icon" aria-hidden="true">
        <Icon />
      </span>
      <div>
        <p className="sp-banner-distance">
          {live ? 'In ' : 'After '}
          {formatDistance(distance)}
        </p>
        <p className="sp-banner-text">{step.instruction}</p>
      </div>
      {/* Read out once per instruction; the distance above changes too often to announce. */}
      <p className="sr-only" role="status">{`Next: ${step.instruction}`}</p>
    </section>
  );
}

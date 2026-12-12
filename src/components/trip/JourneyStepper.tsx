import { Check } from 'lucide-react';

import type { NavigationStatus } from '@/types/smartpark';

const steps = ['Plan', 'Drive', 'Park', 'Walk', 'Arrive'] as const;

const currentIndex: Record<NavigationStatus, number> = {
  idle: 0,
  destination_selected: 0,
  driving: 1,
  parked: 2,
  walking: 3,
  arrived: 4,
};

/** Shows where the trip is: Plan, Drive, Park, Walk, Arrive. */
export default function JourneyStepper({ status }: { status: NavigationStatus }) {
  const current = currentIndex[status];
  return (
    <ol className="sp-stepper" aria-label="Trip progress">
      {steps.map((label, index) => {
        const done = index < current || (status === 'arrived' && index === current);
        return (
          <li
            key={label}
            className={`sp-stepper-item${done ? ' is-done' : ''}${index === current && !done ? ' is-current' : ''}`}
            aria-current={index === current ? 'step' : undefined}
          >
            <span className="sp-stepper-dot" aria-hidden="true">
              {done ? <Check /> : index + 1}
            </span>
            <span className="sp-stepper-label">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

import { MapPin } from 'lucide-react';

import { formatRouteSummary } from '@/lib/format';
import type {
  Destination,
  NavigationStatus,
  ParkingFacility,
  RouteResult,
} from '@/types/smartpark';

type GuidanceStatus = Exclude<NavigationStatus, 'idle' | 'destination_selected'>;

type Props = {
  status: GuidanceStatus;
  destination: Destination;
  selectedParking: ParkingFacility | null;
  drivingRoute: RouteResult | null;
  walkingRoute: RouteResult | null;
  isRouting: boolean;
  onParked: () => void;
  onStartWalking: () => void;
  onArrived: () => void;
  onReset: () => void;
};

const copy: Record<GuidanceStatus, { title: string; description: string }> = {
  driving: { title: 'Drive to parking', description: 'Follow the route to your selected parking.' },
  parked: { title: 'You’re parked', description: 'Parking confirmed. Continue on foot.' },
  walking: {
    title: 'Walk to your destination',
    description: 'Follow the walking route to your destination.',
  },
  arrived: { title: 'You’ve arrived', description: 'You have arrived at your destination.' },
};

export default function JourneyGuidance({
  status,
  destination,
  selectedParking,
  drivingRoute,
  walkingRoute,
  isRouting,
  onParked,
  onStartWalking,
  onArrived,
  onReset,
}: Props) {
  const { title, description } = copy[status];
  const onFoot = status === 'walking' || status === 'arrived';
  return (
    <div className="sp-guidance">
      <p className="sp-eyebrow">YOUR JOURNEY</p>
      <h2>{title}</h2>
      <p>{description}</p>
      {selectedParking && (
        <div className="sp-guidance-destination">
          <MapPin aria-hidden="true" />
          <span>{onFoot ? destination.name : selectedParking.name || 'Selected parking'}</span>
        </div>
      )}
      {status === 'driving' && drivingRoute && (
        <p className="sp-route-summary">Driving route · {formatRouteSummary(drivingRoute)}</p>
      )}
      {status === 'walking' && walkingRoute && (
        <p className="sp-route-summary">Walking route · {formatRouteSummary(walkingRoute)}</p>
      )}
      {status === 'driving' && (
        <button type="button" className="sp-primary-action" onClick={onParked}>
          I’ve parked
        </button>
      )}
      {status === 'parked' && (
        <button
          type="button"
          className="sp-primary-action"
          disabled={isRouting}
          onClick={onStartWalking}
        >
          {isRouting ? 'Finding walking route…' : 'Start walking'}
        </button>
      )}
      {status === 'walking' && (
        <button type="button" className="sp-primary-action" onClick={onArrived}>
          I’ve arrived
        </button>
      )}
      {status === 'arrived' && (
        <button type="button" className="sp-primary-action" onClick={onReset}>
          Plan another trip
        </button>
      )}
    </div>
  );
}

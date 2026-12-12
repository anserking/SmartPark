import { ExternalLink, MapPin, Navigation } from 'lucide-react';

import JourneyStepper from '@/components/trip/JourneyStepper';
import NextStepBanner from '@/components/trip/NextStepBanner';
import ParkedCarControl from '@/components/trip/ParkedCarControl';
import { formatArrivalClock, formatDistance, formatDuration } from '@/lib/format';
import { googleMapsDirectionsUrl } from '@/lib/mapsLinks';
import type { RouteProgress } from '@/lib/routeMath';
import type { TripLegs } from '@/hooks/useTripRoutes';
import type {
  Coordinate,
  Destination,
  NavigationStatus,
  ParkingFacility,
  RouteResult,
  VehicleType,
} from '@/types/smartpark';

type GuidanceStatus = Exclude<NavigationStatus, 'idle' | 'destination_selected'>;

type Props = {
  status: GuidanceStatus;
  destination: Destination;
  selectedParking: ParkingFacility | null;
  vehicleType: VehicleType;
  /** The route being followed: driving while driving, walking while walking. */
  route: RouteResult | null;
  progress: RouteProgress | null;
  /** True when progress comes from a live position rather than the start of the route. */
  live: boolean;
  origin: Coordinate | null;
  legs: TripLegs;
  nearParking: boolean;
  isRouting: boolean;
  /** The next-instruction banner, drawn here on desktop; on phones it sits above the map. */
  showBanner: boolean;
  onParked: () => void;
  onNotYet: () => void;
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
  vehicleType,
  route,
  progress,
  live,
  origin,
  legs,
  nearParking,
  isRouting,
  showBanner,
  onParked,
  onNotYet,
  onStartWalking,
  onArrived,
  onReset,
}: Props) {
  const { title, description } = copy[status];
  const onFoot = status === 'walking' || status === 'arrived';
  const moving = (status === 'driving' || status === 'walking') && route;
  const target =
    status === 'driving' ? selectedParking?.location : status === 'walking' ? destination.location : null;
  const mapsMode = status === 'walking' ? 'walk' : vehicleType;
  const steps = route?.steps ?? [];
  const totalSeconds = (legs.drive?.seconds ?? 0) + (legs.walk?.seconds ?? 0);
  const elapsedSeconds = legs.startedAt ? Math.max(0, (Date.now() - legs.startedAt) / 1000) : null;

  return (
    <div className="sp-guidance">
      <JourneyStepper status={status} />
      <h2>{title}</h2>
      <p>{description}</p>
      {selectedParking && (
        <div className="sp-guidance-destination">
          <MapPin aria-hidden="true" />
          <span>{onFoot ? destination.name : selectedParking.name || 'Selected parking'}</span>
        </div>
      )}

      {moving && showBanner && progress && <NextStepBanner route={route} progress={progress} live={live} />}

      {moving && progress && (
        <div className="sp-eta" role="group" aria-label="Trip progress">
          <p className="sp-eta-main">
            <strong>{formatArrivalClock(progress.remainingSeconds)}</strong>
            <span>arrive</span>
          </p>
          <p>
            <strong>{formatDuration(progress.remainingSeconds)}</strong>
            <span>left</span>
          </p>
          <p>
            <strong>{formatDistance(progress.remainingMeters)}</strong>
            <span>to go</span>
          </p>
        </div>
      )}
      {status === 'driving' && route?.trafficAware && (
        <p className="sp-note">Time includes current traffic.</p>
      )}
      {moving && !live && (
        <p className="sp-note">Live turn updates need your device location; showing the planned route.</p>
      )}
      {moving && progress?.offRoute && (
        <p role="alert" className="sp-action-error">
          You’re off the planned route. Open Google Maps for fresh directions, or cancel and plan again.
        </p>
      )}

      {status === 'driving' && nearParking && (
        <div className="sp-near" role="alert">
          <p>
            You’re close to <strong>{selectedParking?.name || 'your parking'}</strong>. Have you parked?
          </p>
          <div>
            <button type="button" className="sp-primary-action" onClick={onParked}>
              Yes, I’ve parked
            </button>
            <button type="button" className="sp-chip" onClick={onNotYet}>
              Not yet
            </button>
          </div>
        </div>
      )}

      {moving && steps.length > 0 && (
        <details className="sp-steps">
          <summary>All steps ({steps.length})</summary>
          <ol>
            {steps.map((step, index) => (
              <li key={`${index}-${step.instruction}`} aria-current={progress?.stepIndex === index ? 'step' : undefined}>
                <span>{step.instruction}</span>
                {step.detail && <small>{step.detail}</small>}
                <small>{formatDistance(step.distanceMeters)}</small>
              </li>
            ))}
          </ol>
        </details>
      )}

      {status === 'driving' && !nearParking && (
        <button type="button" className="sp-primary-action" onClick={onParked}>
          I’ve parked
        </button>
      )}
      {status === 'parked' && (
        <>
          {selectedParking && <ParkedCarControl location={selectedParking.location} />}
          <button
            type="button"
            className="sp-primary-action"
            disabled={isRouting}
            onClick={onStartWalking}
          >
            {isRouting ? 'Finding walking route…' : 'Start walking'}
          </button>
        </>
      )}
      {status === 'walking' && (
        <button type="button" className="sp-primary-action" onClick={onArrived}>
          I’ve arrived
        </button>
      )}
      {moving && target && (
        <a
          className="sp-secondary-action"
          href={googleMapsDirectionsUrl({ destination: target, origin: live ? null : origin, mode: mapsMode })}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Navigation aria-hidden="true" />
          Open in Google Maps
          <ExternalLink aria-hidden="true" />
        </a>
      )}

      {status === 'arrived' && (
        <>
          <dl className="sp-summary">
            {legs.drive && (
              <div>
                <dt>Drive</dt>
                <dd>
                  {formatDuration(legs.drive.seconds)} · {formatDistance(legs.drive.meters)}
                </dd>
              </div>
            )}
            {legs.walk && (
              <div>
                <dt>Walk</dt>
                <dd>
                  {formatDuration(legs.walk.seconds)} · {formatDistance(legs.walk.meters)}
                </dd>
              </div>
            )}
            {totalSeconds > 0 && (
              <div>
                <dt>Planned total</dt>
                <dd>{formatDuration(totalSeconds)}</dd>
              </div>
            )}
            {elapsedSeconds !== null && (
              <div>
                <dt>Trip took</dt>
                <dd>{formatDuration(elapsedSeconds)}</dd>
              </div>
            )}
          </dl>
          {selectedParking && <ParkedCarControl location={selectedParking.location} />}
          <button type="button" className="sp-primary-action" onClick={onReset}>
            Plan another trip
          </button>
        </>
      )}
    </div>
  );
}

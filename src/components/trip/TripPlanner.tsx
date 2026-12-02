import { forwardRef } from 'react';
import { AlertCircle, Loader2, Navigation } from 'lucide-react';

import DestinationSearch from '@/components/DestinationSearch';
import SourceLocationSearch, { type SourceSelection } from '@/components/SourceLocationSearch';
import type { Coordinate } from '@/types/smartpark';

type Props = {
  active: boolean;
  locked: boolean;
  currentLocation: Coordinate | null;
  locationLoading: boolean;
  locationUnavailable: boolean;
  searchBias?: Coordinate;
  sourceSelection: SourceSelection | null;
  onSourceSelect: (source: SourceSelection | null) => void;
  pickingOnMap: boolean;
  onToggleMapPick: () => void;
};

const TripPlanner = forwardRef<HTMLElement, Props>(function TripPlanner(
  {
    active,
    locked,
    currentLocation,
    locationLoading,
    locationUnavailable,
    searchBias,
    sourceSelection,
    onSourceSelect,
    pickingOnMap,
    onToggleMapPick,
  },
  ref,
) {
  return (
    <section
      ref={ref}
      aria-label="Trip planner"
      className={`sp-planner${active ? ' sp-planner--active' : ''}`}
    >
      <div className="sp-planner-heading">
        <div>
          <p className="sp-eyebrow">SMARTPARK · KARACHI</p>
          <h1>Park closer. Get there easier.</h1>
          <p className="sp-planner-subtitle">
            Find a place near your destination, then drive and walk with one route.
          </p>
        </div>
        <span className="sp-planner-symbol" aria-hidden="true">
          <Navigation />
        </span>
      </div>
      <div className="sp-route-fields">
        <SourceLocationSearch
          currentLocation={currentLocation}
          selected={sourceSelection}
          onSelect={onSourceSelect}
          pickingOnMap={pickingOnMap}
          onToggleMapPick={onToggleMapPick}
          disabled={locked}
        />
        <DestinationSearch bias={searchBias} disabled={locked} />
      </div>
      {locationLoading && (
        <p role="status" className="sp-planner-notice">
          <Loader2 aria-hidden="true" className="sp-spin" />
          Finding your location…
        </p>
      )}
      {locationUnavailable && (
        <p role="alert" className="sp-planner-notice sp-planner-notice--warning">
          <AlertCircle aria-hidden="true" />
          Location is unavailable. You can search or pin a starting point.
        </p>
      )}
    </section>
  );
});

export default TripPlanner;

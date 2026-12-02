import { AlertCircle, ArrowUpDown, Loader2 } from 'lucide-react';

import DestinationSearch, { type DestinationSeed } from '@/components/DestinationSearch';
import SourceLocationSearch, { type SourceSelection } from '@/components/SourceLocationSearch';
import CategoryChips from '@/components/trip/CategoryChips';
import type { Coordinate } from '@/types/smartpark';

export type RouteFieldsProps = {
  locked: boolean;
  currentLocation: Coordinate | null;
  locationLoading: boolean;
  locationUnavailable: boolean;
  searchBias?: Coordinate;
  sourceSelection: SourceSelection | null;
  onSourceSelect: (source: SourceSelection | null) => void;
  pickingOnMap: boolean;
  onToggleMapPick: () => void;
  canSwap: boolean;
  onSwap: () => void;
  showCategories: boolean;
  onPickCategory: (query: string) => void;
  destinationSeed: DestinationSeed | null;
};

/** Start and destination fields with swap and category shortcuts. Used on desktop and in the phone's route editor. */
export default function RouteFields({
  locked,
  currentLocation,
  locationLoading,
  locationUnavailable,
  searchBias,
  sourceSelection,
  onSourceSelect,
  pickingOnMap,
  onToggleMapPick,
  canSwap,
  onSwap,
  showCategories,
  onPickCategory,
  destinationSeed,
}: RouteFieldsProps) {
  return (
    <>
      <div className="sp-route-fields">
        <button
          type="button"
          className="sp-swap"
          disabled={locked || !canSwap}
          onClick={onSwap}
          title="Swap start and destination"
        >
          <ArrowUpDown aria-hidden="true" />
          Swap
        </button>
        <SourceLocationSearch
          currentLocation={currentLocation}
          selected={sourceSelection}
          onSelect={onSourceSelect}
          pickingOnMap={pickingOnMap}
          onToggleMapPick={onToggleMapPick}
          disabled={locked}
        />
        <DestinationSearch bias={searchBias} disabled={locked} seed={destinationSeed} />
      </div>
      {showCategories && (
        <div className="sp-chip-row sp-chip-row--categories" aria-label="Search by place type">
          <CategoryChips onPick={onPickCategory} />
        </div>
      )}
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
    </>
  );
}

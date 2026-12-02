import { AlertCircle, Loader2, MapPin } from 'lucide-react';

import { formatDistance } from '@/lib/format';
import type { ParkingRecommendation } from '@/types/smartpark';

type HeadingProps = {
  destinationName: string;
  count: number | null;
};

export function ParkingHeading({ destinationName, count }: HeadingProps) {
  return (
    <div className="sp-sheet-heading">
      <div>
        <p className="sp-eyebrow">PARKING NEAR</p>
        <h2>{destinationName}</h2>
        <p>Closest places first · up to five options</p>
      </div>
      {count !== null && (
        <span className="sp-result-count" aria-label={`${count} parking options`}>
          {count}
        </span>
      )}
    </div>
  );
}

type ListProps = {
  spots: ParkingRecommendation[] | undefined;
  loading: boolean;
  error: Error | null;
  selectedSpotId: string | null;
  onSelect: (spot: ParkingRecommendation) => void;
  onHighlight: (spotId: string | null) => void;
};

export function ParkingList({
  spots,
  loading,
  error,
  selectedSpotId,
  onSelect,
  onHighlight,
}: ListProps) {
  return (
    <div className="sp-sheet-scroll">
      {loading ? (
        <div role="status" className="sp-results-state">
          <Loader2 aria-hidden="true" className="sp-spin" />
          <p>Finding parking near your destination…</p>
        </div>
      ) : error ? (
        <div role="alert" className="sp-results-state sp-results-state--error">
          <AlertCircle aria-hidden="true" />
          <p>Parking recommendations are unavailable: {error.message}</p>
        </div>
      ) : spots && spots.length > 0 ? (
        <ul className="sp-parking-list">
          {spots.map((spot, index) => {
            const selected = selectedSpotId === spot.id;
            return (
              <li key={spot.id}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelect(spot)}
                  onMouseEnter={() => onHighlight(spot.id)}
                  onMouseLeave={() => onHighlight(null)}
                  onFocus={() => onHighlight(spot.id)}
                  onBlur={() => onHighlight(null)}
                  className={`sp-parking-option${selected ? ' is-selected' : ''}`}
                >
                  <span className="sp-option-index" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className="sp-option-main">
                    <span className="sp-option-title">
                      {spot.name || `${spot.parkingType.replace(/_/g, ' ')} parking`}
                    </span>
                    {spot.address && <span className="sp-option-address">{spot.address}</span>}
                    <span className="sp-option-meta">
                      <span>{spot.source === 'google_maps' ? 'Google Maps' : 'SmartPark'}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {spot.verificationStatus === 'verified'
                          ? 'Verified'
                          : 'Availability not confirmed'}
                      </span>
                    </span>
                  </span>
                  <span className="sp-option-distance">
                    <strong>{formatDistance(spot.destinationDistanceMeters)}</strong>
                    <small>from place</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="sp-results-state">
          <MapPin aria-hidden="true" />
          <p>No parking was found near this destination. Try another place.</p>
        </div>
      )}
      <p className="sp-distance-note">
        Distances to parking are straight-line estimates. Your driving route follows roads.
      </p>
    </div>
  );
}

import { AlertCircle, Check, MapPin, Star } from 'lucide-react';

import SavePlaceControl from '@/components/trip/SavePlaceControl';
import { formatDistance, formatDuration } from '@/lib/format';
import {
  estimateWalkMinutes,
  feeLabel,
  openState,
  todaysHours,
  type SortMode,
} from '@/lib/parkingView';
import { placePhotoUrl } from '@/services/places';
import type { Destination, ParkingRecommendation } from '@/types/smartpark';

type HeadingProps = {
  destination: Destination;
  count: number | null;
};

export function ParkingHeading({ destination, count }: HeadingProps) {
  return (
    <div className="sp-sheet-heading">
      <div>
        <p className="sp-eyebrow">PARKING NEAR</p>
        <h2>{destination.name}</h2>
        <p>Up to five options near your destination</p>
      </div>
      <div className="sp-heading-tools">
        <SavePlaceControl destination={destination} />
        {count !== null && (
          <span className="sp-result-count" aria-label={`${count} parking options`}>
            {count}
          </span>
        )}
      </div>
    </div>
  );
}

const sortLabels: Record<SortMode, string> = {
  closest: 'Closest',
  top_rated: 'Top rated',
  cheapest: 'Cheapest',
};

type ListProps = {
  /** Options after sorting and filtering, in the order shown (and numbered on the map). */
  spots: ParkingRecommendation[];
  totalCount: number;
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
  selectedSpotId: string | null;
  onSelect: (spot: ParkingRecommendation) => void;
  onHighlight: (spotId: string | null) => void;
  best: { id: string; reason: string } | null;
  sorts: SortMode[];
  sortMode: SortMode;
  onSortChange: (mode: SortMode) => void;
  canFilterOpen: boolean;
  openNowOnly: boolean;
  onToggleOpenNow: () => void;
  radiusMeters: number;
  onWiden: (() => void) | null;
};

export function ParkingList({
  spots,
  totalCount,
  loading,
  error,
  onRetry,
  selectedSpotId,
  onSelect,
  onHighlight,
  best,
  sorts,
  sortMode,
  onSortChange,
  canFilterOpen,
  openNowOnly,
  onToggleOpenNow,
  radiusMeters,
  onWiden,
}: ListProps) {
  if (loading) {
    return (
      <div className="sp-sheet-scroll">
        <p role="status" className="sr-only">
          Finding parking near your destination
        </p>
        <ul className="sp-parking-list" aria-hidden="true">
          {[0, 1, 2].map((index) => (
            <li key={index} className="sp-skeleton-card">
              <span className="sp-skeleton sp-skeleton--dot" />
              <span className="sp-skeleton-lines">
                <span className="sp-skeleton" />
                <span className="sp-skeleton sp-skeleton--short" />
                <span className="sp-skeleton sp-skeleton--meta" />
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (error) {
    return (
      <div className="sp-sheet-scroll">
        <div role="alert" className="sp-results-state sp-results-state--error">
          <AlertCircle aria-hidden="true" />
          <div>
            <p>Parking recommendations are unavailable: {error.message}</p>
            <button type="button" className="sp-text-action" onClick={onRetry}>
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }

  const showFilters = totalCount > 1 && (sorts.length > 1 || canFilterOpen);
  return (
    <div className="sp-sheet-scroll">
      {showFilters && (
        <div className="sp-filter-row">
          <div className="sp-filter-group" role="group" aria-label="Sort parking options">
            {sorts.map((mode) => (
              <button
                key={mode}
                type="button"
                className="sp-chip"
                aria-pressed={sortMode === mode}
                onClick={() => onSortChange(mode)}
              >
                {sortLabels[mode]}
              </button>
            ))}
          </div>
          {canFilterOpen && (
            <button
              type="button"
              className="sp-chip"
              aria-pressed={openNowOnly}
              onClick={onToggleOpenNow}
            >
              Open now
            </button>
          )}
        </div>
      )}

      {totalCount === 0 ? (
        <div className="sp-results-state">
          <MapPin aria-hidden="true" />
          <div>
            <p>
              No parking was found within {formatDistance(radiusMeters)} of this destination.
              {onWiden ? '' : ' Try a nearby landmark, or pin a different place.'}
            </p>
            {onWiden && (
              <button type="button" className="sp-text-action" onClick={onWiden}>
                Search a wider area
              </button>
            )}
          </div>
        </div>
      ) : spots.length === 0 ? (
        <div className="sp-results-state">
          <MapPin aria-hidden="true" />
          <div>
            <p>None of these places are reported open right now.</p>
            <button type="button" className="sp-text-action" onClick={onToggleOpenNow}>
              Show all {totalCount}
            </button>
          </div>
        </div>
      ) : (
        <ul className="sp-parking-list">
          {spots.map((spot, index) => (
            <ParkingCard
              key={spot.id}
              spot={spot}
              rank={index + 1}
              selected={selectedSpotId === spot.id}
              bestReason={best?.id === spot.id ? best.reason : null}
              onSelect={onSelect}
              onHighlight={onHighlight}
            />
          ))}
        </ul>
      )}
      <p className="sp-distance-note">
        Google doesn’t confirm whether these places have space. Distances to the destination are
        straight-line estimates and walk times are rough; drive times use current traffic.
      </p>
    </div>
  );
}

type CardProps = {
  spot: ParkingRecommendation;
  rank: number;
  selected: boolean;
  bestReason: string | null;
  onSelect: (spot: ParkingRecommendation) => void;
  onHighlight: (spotId: string | null) => void;
};

function ParkingCard({ spot, rank, selected, bestReason, onSelect, onHighlight }: CardProps) {
  const state = openState(spot);
  const fee = feeLabel(spot);
  const photo = spot.photos[0];
  const credit = photo?.authors[0]?.name;
  const hours = todaysHours(spot.openingHours);
  const bikeOnly = spot.supportsCar === false && spot.supportsBike === true;

  return (
    <li className={`sp-parking-card${selected ? ' is-selected' : ''}`}>
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(spot)}
        onMouseEnter={() => onHighlight(spot.id)}
        onMouseLeave={() => onHighlight(null)}
        onFocus={() => onHighlight(spot.id)}
        onBlur={() => onHighlight(null)}
        className="sp-parking-option"
      >
        <span className="sp-option-index" aria-hidden="true">
          {rank}
        </span>
        <span className="sp-option-main">
          {bestReason && (
            <span className="sp-best">
              <span className="sp-badge-best">
                <Check aria-hidden="true" />
                Best match
              </span>
              <span className="sp-option-reason">{bestReason}</span>
            </span>
          )}
          <span className="sp-option-title">
            {spot.name || `${spot.parkingType.replace(/_/g, ' ')} parking`}
          </span>
          {spot.address && <span className="sp-option-address">{spot.address}</span>}
          <span className="sp-option-meta">
            {spot.rating !== null && (
              <span
                className="sp-rating"
                role="img"
                aria-label={`Rated ${spot.rating.toFixed(1)} out of 5${
                  spot.ratingCount !== null ? ` from ${spot.ratingCount} reviews` : ''
                }`}
              >
                <Star aria-hidden="true" fill="currentColor" />
                {spot.rating.toFixed(1)}
                {spot.ratingCount !== null && <span>({spot.ratingCount})</span>}
              </span>
            )}
            {state !== 'unknown' && (
              <span className={`sp-status sp-status--${state}`}>
                {state === 'open' ? 'Open now' : 'Closed now'}
              </span>
            )}
            <span>≈ {estimateWalkMinutes(spot.destinationDistanceMeters)} min walk</span>
            {spot.userDriveSeconds !== null ? (
              <span>
                {formatDuration(spot.userDriveSeconds)} drive
                {spot.userDriveMeters !== null && ` · ${formatDistance(spot.userDriveMeters)}`}
              </span>
            ) : (
              spot.userDistanceMeters !== null && (
                <span>{formatDistance(spot.userDistanceMeters)} from you</span>
              )
            )}
            {fee && <span>{fee}</span>}
            {bikeOnly && <span>Bikes only</span>}
            {spot.verificationStatus === 'verified' && (
              <span className="sp-status sp-status--open">Verified</span>
            )}
          </span>
        </span>
        <span className="sp-option-side">
          <span className="sp-option-distance">
            <strong>{formatDistance(spot.destinationDistanceMeters)}</strong>
            <small>from place</small>
          </span>
          {photo && (
            <span className="sp-option-photo">
              <img
                src={placePhotoUrl(photo.name, 160)}
                alt=""
                loading="lazy"
                onError={(event) => {
                  event.currentTarget.parentElement?.classList.add('is-broken');
                }}
              />
              {credit && <small title={`Photo: ${credit}`}>© {credit}</small>}
            </span>
          )}
        </span>
      </button>

      {selected && (hours || spot.photos.length > 0) && (
        <div className="sp-option-extra">
          {hours && (
            <p className="sp-option-hours">
              <strong>Today</strong> {hours}
            </p>
          )}
          {spot.photos.length > 0 && (
            <ul className="sp-gallery" aria-label="Photos of this place">
              {spot.photos.map((item) => (
                <li key={item.name}>
                  <img src={placePhotoUrl(item.name, 400)} alt="" loading="lazy" />
                  {item.authors[0] && (
                    <small>
                      Photo:{' '}
                      {item.authors[0].uri ? (
                        <a href={item.authors[0].uri} target="_blank" rel="noopener noreferrer">
                          {item.authors[0].name}
                        </a>
                      ) : (
                        item.authors[0].name
                      )}
                    </small>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

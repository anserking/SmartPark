import { forwardRef } from 'react';
import { Crosshair, MapPin, Pencil, X } from 'lucide-react';

import DestinationSearch, { type DestinationSeed } from '@/components/DestinationSearch';
import ThemeSwitch from '@/components/ThemeSwitch';
import CategoryChips from '@/components/trip/CategoryChips';
import type { Coordinate, Destination } from '@/types/smartpark';

type Props = {
  destination: Destination | null;
  /** Name of the start, or null when no start has been chosen yet. */
  sourceLabel: string | null;
  locked: boolean;
  searchBias?: Coordinate;
  destinationSeed: DestinationSeed | null;
  onEditRoute: () => void;
  onCancel: () => void;
  onPickCategory: (query: string) => void;
};

/**
 * Phone top bar. Before a destination: a floating search pill with shortcuts.
 * After: a compact route card that frees the screen for the map and parking sheet.
 */
const MobileTripBar = forwardRef<HTMLElement, Props>(function MobileTripBar(
  {
    destination,
    sourceLabel,
    locked,
    searchBias,
    destinationSeed,
    onEditRoute,
    onCancel,
    onPickCategory,
  },
  ref,
) {
  if (!destination) {
    return (
      <header ref={ref} className="sp-mtop">
        <div className="sp-pill">
          <span className="sp-pill-mark" aria-hidden="true">
            <MapPin />
          </span>
          <DestinationSearch variant="pill" bias={searchBias} seed={destinationSeed} />
          <ThemeSwitch />
        </div>
        <div className="sp-mtop-chips" aria-label="Starting point and place types">
          <button type="button" className="sp-chip sp-chip--float" onClick={onEditRoute}>
            <Crosshair aria-hidden="true" />
            From: {sourceLabel ?? 'choose a start'}
          </button>
          <CategoryChips onPick={onPickCategory} className="sp-chip--float" />
        </div>
      </header>
    );
  }

  return (
    <header ref={ref} className="sp-mtop">
      <section className="sp-route-card" aria-label="Your route">
        <button
          type="button"
          className="sp-icon-btn"
          onClick={onCancel}
          aria-label="Cancel trip"
          title="Cancel trip"
        >
          <X aria-hidden="true" />
        </button>
        <ol className="sp-route-rows">
          <li>
            <span className="sp-route-dot sp-route-dot--start" aria-hidden="true" />
            <span className="sp-route-label">From</span>
            <span className="sp-route-name">{sourceLabel ?? 'Choose a starting point'}</span>
          </li>
          <li>
            <span className="sp-route-dot sp-route-dot--end" aria-hidden="true" />
            <span className="sp-route-label">To</span>
            <span className="sp-route-name">{destination.name}</span>
          </li>
        </ol>
        {!locked && (
          <button
            type="button"
            className="sp-icon-btn"
            onClick={onEditRoute}
            aria-label="Edit route"
            title="Edit route"
          >
            <Pencil aria-hidden="true" />
          </button>
        )}
      </section>
    </header>
  );
});

export default MobileTripBar;

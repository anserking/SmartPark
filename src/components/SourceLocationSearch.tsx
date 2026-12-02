import { useEffect, useState } from 'react';
import { Crosshair, MapPin } from 'lucide-react';

import PlaceAutocomplete from '@/components/search/PlaceAutocomplete';
import type { Coordinate } from '@/types/smartpark';

export type SourceSelection = { name: string; location: Coordinate };

type Props = {
  currentLocation: Coordinate | null;
  selected: SourceSelection | null;
  onSelect: (source: SourceSelection | null) => void;
  pickingOnMap: boolean;
  onToggleMapPick: () => void;
  disabled?: boolean;
};

export default function SourceLocationSearch({
  currentLocation,
  selected,
  onSelect,
  pickingOnMap,
  onToggleMapPick,
  disabled = false,
}: Props) {
  const [query, setQuery] = useState(selected?.name ?? '');

  useEffect(() => {
    setQuery(selected?.name ?? '');
  }, [selected?.name]);

  return (
    <PlaceAutocomplete
      className="sp-source-search"
      label="Starting location"
      placeholder={currentLocation ? 'Current location or search a place' : 'Search a starting place'}
      subject="starting places"
      value={query}
      selectedName={selected?.name}
      bias={currentLocation}
      disabled={disabled}
      onValueChange={setQuery}
      onPick={(place) => {
        onSelect({ name: place.name, location: place.location });
        setQuery(place.name);
      }}
    >
      <div className="sp-chip-row">
        <button
          type="button"
          className="sp-chip"
          disabled={disabled || !currentLocation}
          onClick={() => {
            onSelect(null);
            setQuery('');
          }}
        >
          <Crosshair aria-hidden="true" />
          Use my location
        </button>
        <button
          type="button"
          className="sp-chip"
          disabled={disabled}
          aria-pressed={pickingOnMap}
          onClick={onToggleMapPick}
        >
          <MapPin aria-hidden="true" />
          {pickingOnMap ? 'Click a point on the map' : 'Choose on map'}
        </button>
      </div>
      {selected && (
        <p className="sp-source-caption" aria-live="polite">
          Starting from {selected.name}
        </p>
      )}
    </PlaceAutocomplete>
  );
}

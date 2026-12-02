import { useEffect, useRef, useState } from 'react';

import PlaceAutocomplete from '@/components/search/PlaceAutocomplete';
import { useNavigationStore } from '@/stores/navigationStore';
import type { Coordinate } from '@/types/smartpark';

type DestinationSearchProps = {
  bias?: Coordinate;
  /** Lock the field once the trip has started so typing cannot wipe it. */
  disabled?: boolean;
};

export default function DestinationSearch({ bias, disabled = false }: DestinationSearchProps) {
  const selectedDestination = useNavigationStore((state) => state.selectedDestination);
  const selectDestination = useNavigationStore((state) => state.selectDestination);
  const clearDestination = useNavigationStore((state) => state.clearDestination);
  const [query, setQuery] = useState(selectedDestination?.name ?? '');

  // When the trip is cancelled or reset elsewhere, empty the field instead of
  // leaving the old name behind to trigger a fresh search.
  const previousName = useRef(selectedDestination?.name ?? null);
  const selectedName = selectedDestination?.name ?? null;
  useEffect(() => {
    if (previousName.current && !selectedName && query === previousName.current) {
      setQuery('');
    }
    previousName.current = selectedName;
  }, [selectedName, query]);

  return (
    <PlaceAutocomplete
      className="sp-destination-search"
      label="Destination"
      placeholder="Where are you going?"
      subject="destinations"
      value={query}
      selectedName={selectedDestination?.name}
      bias={bias}
      disabled={disabled}
      onValueChange={(value) => {
        if (selectedDestination) clearDestination();
        setQuery(value);
      }}
      onPick={(destination) => {
        selectDestination(destination);
        setQuery(destination.name);
      }}
    />
  );
}

import { useEffect, useRef, useState } from 'react';

import PlaceAutocomplete from '@/components/search/PlaceAutocomplete';
import { useNavigationStore } from '@/stores/navigationStore';
import type { Coordinate } from '@/types/smartpark';

export type DestinationSeed = { text: string; nonce: number };

type DestinationSearchProps = {
  bias?: Coordinate;
  /** Lock the field once the trip has started so typing cannot wipe it. */
  disabled?: boolean;
  /** `pill` is the phone's floating search bar; `field` is the labelled form field. */
  variant?: 'field' | 'pill';
  /** Puts text in the field from outside (for example a category chip) and searches it. */
  seed?: DestinationSeed | null;
};

export default function DestinationSearch({
  bias,
  disabled = false,
  variant = 'field',
  seed,
}: DestinationSearchProps) {
  const selectedDestination = useNavigationStore((state) => state.selectedDestination);
  const selectDestination = useNavigationStore((state) => state.selectDestination);
  const clearDestination = useNavigationStore((state) => state.clearDestination);
  const [query, setQuery] = useState(selectedDestination?.name ?? '');
  const selectedName = selectedDestination?.name ?? null;

  // Keep the text in step with the destination when it is set or cleared elsewhere
  // (cancelling a trip, swapping the route). Typing clears the destination first, so
  // this never fights the user.
  const previousName = useRef(selectedName);
  useEffect(() => {
    if (previousName.current && !selectedName && query === previousName.current) {
      setQuery('');
    } else if (selectedName && selectedName !== previousName.current) {
      setQuery(selectedName);
    }
    previousName.current = selectedName;
  }, [selectedName, query]);

  // A seed applies once. A field that mounts later (the phone's route editor) starts
  // with the current destination instead of replaying an old seed.
  const seedNonce = seed?.nonce;
  const seedText = seed?.text;
  const handledNonce = useRef(seedNonce);
  useEffect(() => {
    if (seedNonce === handledNonce.current) return;
    handledNonce.current = seedNonce;
    if (seedText !== undefined) setQuery(seedText);
  }, [seedNonce, seedText]);

  return (
    <PlaceAutocomplete
      className={variant === 'pill' ? 'sp-pill-search' : 'sp-destination-search'}
      label="Destination"
      hideLabel={variant === 'pill'}
      placeholder={variant === 'pill' ? 'Search destination' : 'Where are you going?'}
      subject="destinations"
      value={query}
      selectedName={selectedName}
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

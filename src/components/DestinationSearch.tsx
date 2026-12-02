import { useEffect, useMemo, useRef, useState } from 'react';

import PlaceAutocomplete, { type IdleItem } from '@/components/search/PlaceAutocomplete';
import { useResolvedPlaces, useSavedPlaces } from '@/hooks/useSavedPlaces';
import { useNavigationStore } from '@/stores/navigationStore';
import type { Coordinate, Destination } from '@/types/smartpark';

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
  const [focused, setFocused] = useState(false);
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

  // Saved and recent places are stored as IDs; names are fetched fresh while the field has focus.
  const { state: places, addRecent } = useSavedPlaces();
  const homeId = places.saved.home;
  const workId = places.saved.work;
  const recentIds = places.recents;
  const placeIds = useMemo(() => {
    const saved = [homeId, workId].filter((id): id is string => !!id);
    return [...saved, ...recentIds.filter((id) => !saved.includes(id))];
  }, [homeId, workId, recentIds]);
  const resolved = useResolvedPlaces(placeIds, focused && !disabled && !selectedName);
  const idleItems = useMemo<IdleItem[]>(() => {
    const items: IdleItem[] = [];
    const add = (id: string | undefined, kind: IdleItem['kind'], title?: string) => {
      const place = id ? resolved.get(id) : undefined;
      if (!id || !place) return;
      items.push({
        key: `${kind}-${id}`,
        place,
        title: title ?? place.name,
        subtitle: title ? place.name : place.address,
        kind,
      });
    };
    add(homeId, 'home', 'Home');
    add(workId, 'work', 'Work');
    for (const id of recentIds) {
      if (id !== homeId && id !== workId) add(id, 'recent');
    }
    return items;
  }, [homeId, workId, recentIds, resolved]);

  const pick = (destination: Destination) => {
    selectDestination(destination);
    setQuery(destination.name);
    if (destination.placeId) addRecent(destination.placeId);
  };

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
      idleItems={idleItems}
      onFocusChange={setFocused}
      onValueChange={(value) => {
        if (selectedDestination) clearDestination();
        setQuery(value);
      }}
      onPick={pick}
    />
  );
}

import { useCallback, useSyncExternalStore } from 'react';
import { useQueries } from '@tanstack/react-query';

import {
  STORAGE_KEY,
  addRecent,
  clearSaved,
  emptyState,
  parseState,
  removeRecent,
  saveAs,
  type SavedPlacesState,
  type SavedSlot,
} from '@/lib/savedPlaces';
import { getPlaceById } from '@/services/places';
import type { Destination } from '@/types/smartpark';

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedState: SavedPlacesState = emptyState();

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function getSnapshot(): SavedPlacesState {
  const raw = readRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedState = parseState(raw);
  }
  return cachedState;
}

function update(change: (state: SavedPlacesState) => SavedPlacesState): void {
  const next = change(getSnapshot());
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Private mode or a full disk: the places simply are not remembered.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** Recent and saved place IDs from this browser. */
export function useSavedPlaces() {
  const state = useSyncExternalStore(subscribe, getSnapshot, () => emptyState());
  return {
    state,
    addRecent: useCallback((placeId: string) => update((current) => addRecent(current, placeId)), []),
    removeRecent: useCallback((placeId: string) => update((current) => removeRecent(current, placeId)), []),
    saveAs: useCallback(
      (slot: SavedSlot, placeId: string) => update((current) => saveAs(current, slot, placeId)),
      [],
    ),
    clearSaved: useCallback((slot: SavedSlot) => update((current) => clearSaved(current, slot)), []),
  };
}

/**
 * Looks the stored place IDs up again so names are always fresh from Google.
 * Lookups run only while `enabled` (the search field is focused) and live in memory for a few minutes.
 */
export function useResolvedPlaces(placeIds: string[], enabled: boolean): Map<string, Destination> {
  const results = useQueries({
    queries: placeIds.map((placeId) => ({
      queryKey: ['place', placeId],
      enabled,
      queryFn: ({ signal }: { signal: AbortSignal }) => getPlaceById(placeId, signal),
      staleTime: 5 * 60 * 1000,
      retry: false,
    })),
  });
  const resolved = new Map<string, Destination>();
  placeIds.forEach((placeId, index) => {
    const data = results[index]?.data;
    if (data) resolved.set(placeId, data);
  });
  return resolved;
}

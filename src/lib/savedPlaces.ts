/**
 * Recent and saved (Home/Work) places.
 *
 * Only Google place IDs are kept, never names or addresses: IDs may be stored, and the
 * name is fetched again when the place is shown. Everything stays in this browser.
 */
export type SavedSlot = 'home' | 'work';

export type SavedPlacesState = {
  recents: string[];
  saved: Partial<Record<SavedSlot, string>>;
};

export const STORAGE_KEY = 'smartpark.places.v1';
export const MAX_RECENTS = 5;

const PLACE_ID_PATTERN = /^[A-Za-z0-9_-]{5,300}$/;
const isPlaceId = (value: unknown): value is string =>
  typeof value === 'string' && PLACE_ID_PATTERN.test(value);

export const emptyState = (): SavedPlacesState => ({ recents: [], saved: {} });

/** Reads and validates stored data; anything unexpected is ignored. */
export function parseState(raw: string | null): SavedPlacesState {
  if (!raw) return emptyState();
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return emptyState();
    const { recents, saved } = data as { recents?: unknown; saved?: unknown };
    const state = emptyState();
    if (Array.isArray(recents)) {
      state.recents = [...new Set(recents.filter(isPlaceId))].slice(0, MAX_RECENTS);
    }
    if (typeof saved === 'object' && saved !== null) {
      for (const slot of ['home', 'work'] as const) {
        const value = (saved as Record<string, unknown>)[slot];
        if (isPlaceId(value)) state.saved[slot] = value;
      }
    }
    return state;
  } catch {
    return emptyState();
  }
}

export function addRecent(state: SavedPlacesState, placeId: string): SavedPlacesState {
  if (!isPlaceId(placeId)) return state;
  const recents = [placeId, ...state.recents.filter((id) => id !== placeId)].slice(0, MAX_RECENTS);
  return { ...state, recents };
}

export function removeRecent(state: SavedPlacesState, placeId: string): SavedPlacesState {
  return { ...state, recents: state.recents.filter((id) => id !== placeId) };
}

export function saveAs(state: SavedPlacesState, slot: SavedSlot, placeId: string): SavedPlacesState {
  if (!isPlaceId(placeId)) return state;
  return { ...state, saved: { ...state.saved, [slot]: placeId } };
}

export function clearSaved(state: SavedPlacesState, slot: SavedSlot): SavedPlacesState {
  const saved = { ...state.saved };
  delete saved[slot];
  return { ...state, saved };
}

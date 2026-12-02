import { apiRequest, apiUrl } from '@/services/api';
import { destinationSchema } from '@/services/destinations';
import type { Destination } from '@/types/smartpark';

/** Looks a Google place up by ID, so a saved or recent place can be shown by name again. */
export function getPlaceById(placeId: string, signal?: AbortSignal): Promise<Destination> {
  return apiRequest(`/api/destinations/place/${encodeURIComponent(placeId)}`, destinationSchema, {
    signal,
  });
}

/** Photo URL served by the SmartPark API; the Google key never reaches the browser. */
export function placePhotoUrl(photoName: string, maxWidth: number): string {
  const parameters = new URLSearchParams({ name: photoName, max_width: String(maxWidth) });
  return apiUrl(`/api/places/photo?${parameters.toString()}`);
}

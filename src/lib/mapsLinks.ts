import type { Coordinate, VehicleType } from '@/types/smartpark';

export type TravelMode = VehicleType | 'walk';

const modes: Record<TravelMode, string> = {
  car: 'driving',
  bike: 'two-wheeler',
  walk: 'walking',
};

const pair = (place: Coordinate) => `${place.latitude},${place.longitude}`;

/**
 * A Google Maps directions link, for turn-by-turn navigation in the Google Maps app. Coordinates
 * only; no names are passed along. Without an origin Google Maps starts from the device location.
 */
export function googleMapsDirectionsUrl(options: {
  destination: Coordinate;
  origin?: Coordinate | null;
  mode: TravelMode;
}): string {
  const parameters = new URLSearchParams({
    api: '1',
    destination: pair(options.destination),
    travelmode: modes[options.mode],
  });
  if (options.origin) parameters.set('origin', pair(options.origin));
  return `https://www.google.com/maps/dir/?${parameters.toString()}`;
}

import { describe, expect, it } from 'vitest';

import { googleMapsDirectionsUrl } from '@/lib/mapsLinks';

const destination = { latitude: 24.8021, longitude: 67.03 };
const origin = { latitude: 24.86, longitude: 67.01 };

describe('googleMapsDirectionsUrl', () => {
  it('builds a directions link from coordinates only', () => {
    const url = new URL(googleMapsDirectionsUrl({ destination, origin, mode: 'car' }));
    expect(url.origin + url.pathname).toBe('https://www.google.com/maps/dir/');
    expect(url.searchParams.get('api')).toBe('1');
    expect(url.searchParams.get('origin')).toBe('24.86,67.01');
    expect(url.searchParams.get('destination')).toBe('24.8021,67.03');
    expect(url.searchParams.get('travelmode')).toBe('driving');
  });

  it('maps each mode to Google Maps names', () => {
    const mode = (value: 'car' | 'bike' | 'walk') =>
      new URL(googleMapsDirectionsUrl({ destination, mode: value })).searchParams.get('travelmode');
    expect(mode('car')).toBe('driving');
    expect(mode('bike')).toBe('two-wheeler');
    expect(mode('walk')).toBe('walking');
  });

  it('leaves the origin out so Google Maps uses the device location', () => {
    const url = new URL(googleMapsDirectionsUrl({ destination, origin: null, mode: 'walk' }));
    expect(url.searchParams.has('origin')).toBe(false);
  });
});

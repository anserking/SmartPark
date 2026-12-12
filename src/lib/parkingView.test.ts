import { describe, expect, it } from 'vitest';

import {
  availableSorts,
  bestMatch,
  estimateWalkMinutes,
  feeLabel,
  filterOpenNow,
  openState,
  sortSpots,
  todaysHours,
} from '@/lib/parkingView';
import type { ParkingRecommendation } from '@/types/smartpark';

function spot(id: string, overrides: Partial<ParkingRecommendation> = {}): ParkingRecommendation {
  return {
    id,
    name: id,
    address: null,
    location: { latitude: 24.8, longitude: 67.0 },
    parkingType: 'parking',
    fee: null,
    hourlyFee: null,
    capacity: null,
    supportsCar: null,
    supportsBike: null,
    destinationDistanceMeters: 100,
    destinationDistanceMethod: 'straight_line',
    userDistanceMeters: null,
    userDriveSeconds: null,
    userDriveMeters: null,
    availabilityStatus: 'unknown',
    verificationStatus: 'unverified',
    source: 'google_maps',
    rating: null,
    ratingCount: null,
    openingHours: null,
    photos: [],
    ...overrides,
  };
}

const open = { openNow: true, weekdayDescriptions: [] };
const closed = { openNow: false, weekdayDescriptions: [] };

describe('walk time', () => {
  it('is never below one minute and grows with distance', () => {
    expect(estimateWalkMinutes(10)).toBe(1);
    expect(estimateWalkMinutes(64)).toBe(1);
    expect(estimateWalkMinutes(400)).toBe(6);
    expect(estimateWalkMinutes(800)).toBe(13);
  });
});

describe('opening hours', () => {
  it('reads open, closed and unknown', () => {
    expect(openState(spot('a', { openingHours: open }))).toBe('open');
    expect(openState(spot('b', { openingHours: closed }))).toBe('closed');
    expect(openState(spot('c'))).toBe('unknown');
    expect(openState(spot('d', { openingHours: { openNow: null, weekdayDescriptions: [] } }))).toBe('unknown');
  });

  it('picks today in Karachi time and drops the day name', () => {
    const hours = {
      openNow: true,
      weekdayDescriptions: [
        'Monday: 9:00 AM – 10:00 PM',
        'Tuesday: Open 24 hours',
        'Wednesday: Closed',
        'Thursday: 8:00 AM – 6:00 PM',
        'Friday: 8:00 AM – 6:00 PM',
        'Saturday: 8:00 AM – 6:00 PM',
        'Sunday: 8:00 AM – 6:00 PM',
      ],
    };
    // 2026-12-01 20:00 UTC is already Wednesday 01:00 in Karachi (UTC+5).
    expect(todaysHours(hours, new Date('2026-12-01T20:00:00Z'))).toBe('Closed');
    expect(todaysHours(hours, new Date('2026-12-01T10:00:00Z'))).toBe('Open 24 hours');
    expect(todaysHours({ openNow: true, weekdayDescriptions: ['x'] })).toBeNull();
    expect(todaysHours(null)).toBeNull();
  });
});

describe('fees', () => {
  it('prefers the numeric hourly fee and ignores blanks', () => {
    expect(feeLabel(spot('a', { hourlyFee: 100 }))).toBe('PKR 100/hour');
    expect(feeLabel(spot('b', { fee: ' PKR 50 per visit ' }))).toBe('PKR 50 per visit');
    expect(feeLabel(spot('c', { fee: '  ' }))).toBeNull();
    expect(feeLabel(spot('d'))).toBeNull();
  });
});

describe('sorting and filtering', () => {
  const spots = [
    spot('near-closed', { openingHours: closed, rating: 5, hourlyFee: 10 }),
    spot('mid', { rating: 4.1, ratingCount: 50, hourlyFee: 200 }),
    spot('far-top', { openingHours: open, rating: 4.8, ratingCount: 300, hourlyFee: 100 }),
    spot('unrated'),
  ];

  it('offers only the sorts the data supports', () => {
    expect(availableSorts([spot('a')])).toEqual(['closest']);
    expect(availableSorts(spots)).toEqual(['closest', 'top_rated', 'cheapest']);
  });

  it('keeps API order for closest but moves closed places last', () => {
    expect(sortSpots(spots, 'closest').map((s) => s.id)).toEqual([
      'mid', 'far-top', 'unrated', 'near-closed',
    ]);
  });

  it('sorts by rating then review count, unrated last, closed last', () => {
    expect(sortSpots(spots, 'top_rated').map((s) => s.id)).toEqual([
      'far-top', 'mid', 'unrated', 'near-closed',
    ]);
  });

  it('sorts by fee with unknown fees last', () => {
    expect(sortSpots(spots, 'cheapest').map((s) => s.id)).toEqual([
      'far-top', 'mid', 'unrated', 'near-closed',
    ]);
  });

  it('does not change the input array', () => {
    const copy = [...spots];
    sortSpots(spots, 'top_rated');
    expect(spots).toEqual(copy);
  });

  it('keeps only places reported open now', () => {
    expect(filterOpenNow(spots).map((s) => s.id)).toEqual(['far-top']);
  });
});

describe('best match', () => {
  it('is the closest place not known to be closed', () => {
    const spots = [spot('closed', { openingHours: closed }), spot('next'), spot('later')];
    expect(bestMatch(spots)).toEqual({ id: 'next', reason: 'Closest to your destination' });
  });

  it('mentions when the place is open now', () => {
    expect(bestMatch([spot('a', { openingHours: open }), spot('b')])).toEqual({
      id: 'a',
      reason: 'Closest · open now',
    });
  });

  it('needs at least two options and one that is not closed', () => {
    expect(bestMatch([spot('only')])).toBeNull();
    expect(bestMatch([spot('a', { openingHours: closed }), spot('b', { openingHours: closed })])).toBeNull();
  });
});

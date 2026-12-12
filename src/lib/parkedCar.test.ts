import { describe, expect, it } from 'vitest';

import {
  PARKED_CAR_TTL_MS,
  createParkedCar,
  describeAge,
  parseParkedCar,
} from '@/lib/parkedCar';

const now = Date.UTC(2026, 11, 2, 12, 0, 0);
const spot = { latitude: 24.8021, longitude: 67.03 };

describe('parked car record', () => {
  it('round-trips a saved record and trims the note', () => {
    const car = createParkedCar(spot, '  Level 2, near the lift  ', now);
    expect(car.note).toBe('Level 2, near the lift');
    expect(parseParkedCar(JSON.stringify(car), now + 60_000)).toEqual(car);
  });

  it('caps a very long note', () => {
    expect(createParkedCar(spot, 'x'.repeat(500), now).note).toHaveLength(80);
  });

  it('forgets the record after two days', () => {
    const raw = JSON.stringify(createParkedCar(spot, '', now));
    expect(parseParkedCar(raw, now + PARKED_CAR_TTL_MS - 1000)).not.toBeNull();
    expect(parseParkedCar(raw, now + PARKED_CAR_TTL_MS + 1000)).toBeNull();
  });

  it('ignores missing, malformed or impossible data', () => {
    expect(parseParkedCar(null, now)).toBeNull();
    expect(parseParkedCar('nope', now)).toBeNull();
    expect(parseParkedCar('{}', now)).toBeNull();
    expect(parseParkedCar(JSON.stringify({ location: { latitude: 99, longitude: 0 }, savedAt: now }), now)).toBeNull();
    expect(parseParkedCar(JSON.stringify({ location: spot, savedAt: now + 3_600_000 }), now)).toBeNull();
    expect(parseParkedCar(JSON.stringify({ location: { latitude: '1', longitude: 2 }, savedAt: now }), now)).toBeNull();
  });
});

describe('describeAge', () => {
  it('speaks in minutes, hours and days', () => {
    expect(describeAge(now, now)).toBe('just now');
    expect(describeAge(now - 35 * 60_000, now)).toBe('35 min ago');
    expect(describeAge(now - 3 * 3_600_000, now)).toBe('3 h ago');
    expect(describeAge(now - 30 * 3_600_000, now)).toBe('yesterday');
  });
});

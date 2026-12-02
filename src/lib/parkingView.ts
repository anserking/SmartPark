import type { OpeningHours, ParkingRecommendation } from '@/types/smartpark';

export type SortMode = 'closest' | 'top_rated' | 'cheapest';
export type OpenState = 'open' | 'closed' | 'unknown';

// A rough pace of 4.8 km/h, plus a detour allowance because the distance is a straight line.
const WALK_METERS_PER_MINUTE = 80;
const WALK_DETOUR_FACTOR = 1.25;
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
// SmartPark covers Karachi, and opening hours are read in local time.
const LOCAL_TIME_ZONE = 'Asia/Karachi';

export function estimateWalkMinutes(straightLineMeters: number): number {
  return Math.max(
    1,
    Math.round((straightLineMeters * WALK_DETOUR_FACTOR) / WALK_METERS_PER_MINUTE),
  );
}

export function openState(spot: Pick<ParkingRecommendation, 'openingHours'>): OpenState {
  const openNow = spot.openingHours?.openNow;
  return openNow === true ? 'open' : openNow === false ? 'closed' : 'unknown';
}

/** Today's opening hours as Google describes them, without the day name. */
export function todaysHours(hours: OpeningHours | null, now: Date = new Date()): string | null {
  if (!hours || hours.weekdayDescriptions.length !== 7) return null;
  const dayName = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    timeZone: LOCAL_TIME_ZONE,
  }).format(now);
  const index = WEEKDAYS.indexOf(dayName);
  if (index < 0) return null;
  const text = hours.weekdayDescriptions[index].replace(/^[^:]+:\s*/, '').trim();
  return text || null;
}

export function feeLabel(spot: Pick<ParkingRecommendation, 'fee' | 'hourlyFee'>): string | null {
  if (spot.hourlyFee !== null) return `PKR ${spot.hourlyFee}/hour`;
  return spot.fee && spot.fee.trim() ? spot.fee.trim() : null;
}

export function availableSorts(spots: ParkingRecommendation[]): SortMode[] {
  const sorts: SortMode[] = ['closest'];
  if (spots.some((spot) => spot.rating !== null)) sorts.push('top_rated');
  if (spots.some((spot) => spot.hourlyFee !== null)) sorts.push('cheapest');
  return sorts;
}

export const hasOpeningHours = (spots: ParkingRecommendation[]): boolean =>
  spots.some((spot) => openState(spot) !== 'unknown');

const compare = (a: number, b: number): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Orders the options. Whatever the sort, places reported closed come last, and ties
 * keep the API order (closest to the destination first).
 */
export function sortSpots(spots: ParkingRecommendation[], mode: SortMode): ParkingRecommendation[] {
  const closedRank = (spot: ParkingRecommendation) => (openState(spot) === 'closed' ? 1 : 0);
  return spots
    .map((spot, index) => ({ spot, index }))
    .sort((a, b) => {
      const byClosed = compare(closedRank(a.spot), closedRank(b.spot));
      if (byClosed !== 0) return byClosed;
      if (mode === 'top_rated') {
        const byRating = compare(b.spot.rating ?? -1, a.spot.rating ?? -1);
        if (byRating !== 0) return byRating;
        const byCount = compare(b.spot.ratingCount ?? 0, a.spot.ratingCount ?? 0);
        if (byCount !== 0) return byCount;
      } else if (mode === 'cheapest') {
        const byFee = compare(a.spot.hourlyFee ?? Number.POSITIVE_INFINITY, b.spot.hourlyFee ?? Number.POSITIVE_INFINITY);
        if (byFee !== 0) return byFee;
      }
      return compare(a.index, b.index);
    })
    .map(({ spot }) => spot);
}

/** Only places Google reports as open right now. */
export function filterOpenNow(spots: ParkingRecommendation[]): ParkingRecommendation[] {
  return spots.filter((spot) => openState(spot) === 'open');
}

/**
 * The single "Best match": the closest option that is not known to be closed.
 * Needs at least two options to mean anything.
 */
export function bestMatch(
  spots: ParkingRecommendation[],
): { id: string; reason: string } | null {
  if (spots.length < 2) return null;
  const best = spots.find((spot) => openState(spot) !== 'closed');
  if (!best) return null;
  return {
    id: best.id,
    reason: openState(best) === 'open' ? 'Closest · open now' : 'Closest to your destination',
  };
}

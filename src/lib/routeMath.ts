import type { Coordinate, RouteResult, RouteStep } from '@/types/smartpark';

const EARTH_RADIUS_METERS = 6_371_000;
/** A step counts as finished once the traveller is this close to where it ends. */
export const STEP_REACHED_METERS = 35;
/** Farther than this from the line and the traveller is off the route. */
export const OFF_ROUTE_METERS = 120;

export function distanceMeters(a: Coordinate, b: Coordinate): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

const point = ([longitude, latitude]: [number, number]): Coordinate => ({ latitude, longitude });

export type RouteProgress = {
  /** Index of the step being followed. */
  stepIndex: number;
  /** Index of the route segment the traveller is on; carried between updates. */
  vertexIndex: number;
  step: RouteStep | null;
  /** Distance along the route to where the current step ends (the next manoeuvre). */
  distanceToNextMeters: number | null;
  remainingMeters: number;
  remainingSeconds: number;
  /** Distance from the traveller to the route line, null without a live position. */
  offRouteMeters: number | null;
  offRoute: boolean;
};

export type ProgressMemory = { stepIndex: number; vertexIndex: number };

// How many segments ahead of the last known one to look. Searching forward only keeps a route
// that loops back past its own earlier streets from snapping the traveller backwards.
const SEGMENT_WINDOW = 400;
// Among segments about equally close, the earliest wins: a start next to a later stretch of the
// same route is still the start.
const TIE_TOLERANCE_METERS = 15;

type Projection = { segment: number; distance: number; along: number };

/** Closest point of one segment to the position, in a local flat-earth approximation. */
function projectOnSegment(position: Coordinate, a: Coordinate, b: Coordinate): { distance: number; t: number } {
  const metersPerDegreeLat = 110_574;
  const metersPerDegreeLng = 111_320 * Math.cos((position.latitude * Math.PI) / 180);
  const ax = (a.longitude - position.longitude) * metersPerDegreeLng;
  const ay = (a.latitude - position.latitude) * metersPerDegreeLat;
  const bx = (b.longitude - position.longitude) * metersPerDegreeLng;
  const by = (b.latitude - position.latitude) * metersPerDegreeLat;
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / lengthSquared));
  return { distance: Math.hypot(ax + t * dx, ay + t * dy), t };
}

function projectOnLine(
  line: [number, number][],
  position: Coordinate,
  from: number,
  to: number,
): Projection {
  const found: { segment: number; distance: number; t: number }[] = [];
  let best = Number.POSITIVE_INFINITY;
  for (let segment = from; segment <= to; segment += 1) {
    const result = projectOnSegment(position, point(line[segment]), point(line[segment + 1]));
    found.push({ segment, ...result });
    best = Math.min(best, result.distance);
  }
  const chosen = found.find((item) => item.distance <= best + TIE_TOLERANCE_METERS) ?? found[0];
  let along = 0;
  for (let segment = 0; segment < chosen.segment; segment += 1) {
    along += distanceMeters(point(line[segment]), point(line[segment + 1]));
  }
  along += chosen.t * distanceMeters(point(line[chosen.segment]), point(line[chosen.segment + 1]));
  return { segment: chosen.segment, distance: chosen.distance, along };
}

/**
 * Where the traveller is along a route. Without a live position it describes the start of the
 * route, so the banner and ETA still make sense. Progress only moves forward, and is measured
 * along the route rather than in a straight line, so bends and loops do not confuse it.
 */
export function progressAlongRoute(
  route: RouteResult,
  position: Coordinate | null,
  previous: ProgressMemory = { stepIndex: 0, vertexIndex: 0 },
): RouteProgress {
  const steps = route.steps ?? [];
  const lastStep = Math.max(0, steps.length - 1);
  let stepIndex = Math.min(Math.max(previous.stepIndex, 0), lastStep);
  const line = route.geometry.coordinates;

  if (!position || line.length < 2) {
    return {
      stepIndex,
      vertexIndex: 0,
      step: steps[stepIndex] ?? null,
      distanceToNextMeters: steps[stepIndex]?.distanceMeters ?? null,
      remainingMeters: route.distanceMeters,
      remainingSeconds: route.durationSeconds,
      offRouteMeters: null,
      offRoute: false,
    };
  }

  const lastSegment = line.length - 2;
  const from = Math.min(Math.max(previous.vertexIndex, 0), lastSegment);
  let nearest = projectOnLine(line, position, from, Math.min(lastSegment, from + SEGMENT_WINDOW));
  // Far from everything ahead: the traveller may have rejoined elsewhere, so look everywhere.
  if (nearest.distance > OFF_ROUTE_METERS) {
    const anywhere = projectOnLine(line, position, 0, lastSegment);
    if (anywhere.distance < nearest.distance) nearest = anywhere;
  }

  let lineLength = 0;
  for (let segment = 0; segment <= lastSegment; segment += 1) {
    lineLength += distanceMeters(point(line[segment]), point(line[segment + 1]));
  }
  const traveled = lineLength > 0 ? route.distanceMeters * (nearest.along / lineLength) : 0;
  const remaining = Math.min(Math.max(route.distanceMeters - traveled, 0) + nearest.distance, route.distanceMeters);

  // Where each step ends along the route, scaled so the last one lands on the route's length.
  const stepTotal = steps.reduce((sum, step) => sum + step.distanceMeters, 0);
  const scale = stepTotal > 0 ? route.distanceMeters / stepTotal : 1;
  const stepEnds: number[] = [];
  steps.reduce((sum, step) => {
    const end = sum + step.distanceMeters * scale;
    stepEnds.push(end);
    return end;
  }, 0);
  while (stepIndex < lastStep && traveled >= stepEnds[stepIndex] - STEP_REACHED_METERS) {
    stepIndex += 1;
  }

  const step = steps[stepIndex] ?? null;
  return {
    stepIndex,
    vertexIndex: nearest.segment,
    step,
    distanceToNextMeters: step ? Math.max(0, stepEnds[stepIndex] - traveled) : null,
    remainingMeters: remaining,
    remainingSeconds: route.distanceMeters > 0 ? route.durationSeconds * (remaining / route.distanceMeters) : 0,
    offRouteMeters: nearest.distance,
    offRoute: nearest.distance > OFF_ROUTE_METERS,
  };
}

export type ManeuverKind = 'left' | 'right' | 'straight' | 'uturn' | 'arrive';

/** Groups Google's many maneuver names into the few the banner can draw. */
export function maneuverKind(maneuver: string | null | undefined): ManeuverKind {
  if (!maneuver) return 'straight';
  if (maneuver.includes('UTURN')) return 'uturn';
  if (maneuver.includes('LEFT')) return 'left';
  if (maneuver.includes('RIGHT')) return 'right';
  return 'straight';
}

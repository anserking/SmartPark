import { describe, expect, it } from 'vitest';

import {
  OFF_ROUTE_METERS,
  distanceMeters,
  maneuverKind,
  progressAlongRoute,
} from '@/lib/routeMath';
import type { RouteResult } from '@/types/smartpark';

// A straight route going north along one meridian: about 111 m per 0.001 degrees of latitude.
const line: [number, number][] = [0, 1, 2, 3, 4].map((i) => [67.0, 24.8 + i * 0.001]);
const at = (index: number) => ({ latitude: 24.8 + index * 0.001, longitude: 67.0 });

const route: RouteResult = {
  geometry: { type: 'LineString', coordinates: line },
  distanceMeters: 445,
  durationSeconds: 100,
  steps: [
    { instruction: 'Head north', maneuver: null, distanceMeters: 222, durationSeconds: 50, start: at(0), end: at(2) },
    { instruction: 'Turn right', maneuver: 'TURN_RIGHT', distanceMeters: 223, durationSeconds: 50, start: at(2), end: at(4) },
  ],
};

describe('distanceMeters', () => {
  it('measures a short north-south hop', () => {
    expect(distanceMeters(at(0), at(1))).toBeGreaterThan(105);
    expect(distanceMeters(at(0), at(1))).toBeLessThan(117);
    expect(distanceMeters(at(0), at(0))).toBe(0);
  });
});

describe('progressAlongRoute', () => {
  it('describes the start of the route without a live position', () => {
    const progress = progressAlongRoute(route, null);
    expect(progress.step?.instruction).toBe('Head north');
    expect(progress.distanceToNextMeters).toBe(222);
    expect(progress.remainingMeters).toBe(445);
    expect(progress.remainingSeconds).toBe(100);
    expect(progress.offRoute).toBe(false);
  });

  it('shrinks the remaining distance and time as the traveller moves along', () => {
    const start = progressAlongRoute(route, at(0));
    const middle = progressAlongRoute(route, at(2));
    expect(start.remainingMeters).toBeCloseTo(445, -1);
    expect(middle.remainingMeters).toBeLessThan(start.remainingMeters);
    expect(middle.remainingMeters).toBeGreaterThan(200);
    expect(middle.remainingMeters).toBeLessThan(240);
    expect(middle.remainingSeconds).toBeCloseTo(50, -1);
  });

  it('moves to the next step near the end of the current one, and never back', () => {
    const near = progressAlongRoute(route, at(2));
    expect(near.stepIndex).toBe(1);
    expect(near.step?.instruction).toBe('Turn right');
    // Drifting back toward the start must not rewind the banner.
    expect(progressAlongRoute(route, at(1), { stepIndex: near.stepIndex, vertexIndex: near.vertexIndex }).stepIndex).toBe(1);
    // The last step is never passed.
    expect(progressAlongRoute(route, at(4), { stepIndex: 1, vertexIndex: 0 }).stepIndex).toBe(1);
  });

  it('reports the distance to the next manoeuvre', () => {
    const progress = progressAlongRoute(route, at(1));
    expect(progress.distanceToNextMeters).toBeGreaterThan(100);
    expect(progress.distanceToNextMeters).toBeLessThan(125);
  });

  it('flags a traveller far from the line as off route', () => {
    const near = progressAlongRoute(route, { latitude: 24.802, longitude: 67.0003 });
    const far = progressAlongRoute(route, { latitude: 24.802, longitude: 67.01 });
    expect(near.offRoute).toBe(false);
    expect(far.offRoute).toBe(true);
    expect(far.offRouteMeters).toBeGreaterThan(OFF_ROUTE_METERS);
  });

  it('copes with a route that has no steps', () => {
    const bare = { ...route, steps: undefined };
    const progress = progressAlongRoute(bare, at(1));
    expect(progress.step).toBeNull();
    expect(progress.distanceToNextMeters).toBeNull();
    expect(progress.remainingMeters).toBeGreaterThan(300);
  });
});

describe('progress along a route with a loop', () => {
  // Out along a street, round a block, then back past the first street's start to the end.
  const loop: [number, number][] = [
    [67.0, 24.8], [67.0, 24.801], [67.0, 24.802], [67.001, 24.802], [67.001, 24.8],
    [67.0002, 24.8], [67.0002, 24.8005],
  ];
  const loopRoute: RouteResult = {
    geometry: { type: 'LineString', coordinates: loop },
    distanceMeters: 600,
    durationSeconds: 120,
    steps: [
      { instruction: 'Head north', maneuver: null, distanceMeters: 220, durationSeconds: 40, start: at(0), end: at(2) },
      { instruction: 'Turn right', maneuver: 'TURN_RIGHT', distanceMeters: 220, durationSeconds: 40, start: at(2), end: { latitude: 24.8, longitude: 67.001 } },
      { instruction: 'Turn right, arrive', maneuver: 'TURN_RIGHT', distanceMeters: 160, durationSeconds: 40, start: { latitude: 24.8, longitude: 67.001 }, end: { latitude: 24.8005, longitude: 67.0002 } },
    ],
  };

  it('does not snap back to the early street when the end passes close to it', () => {
    const early = progressAlongRoute(loopRoute, { latitude: 24.8003, longitude: 67.0 });
    const late = progressAlongRoute(
      loopRoute,
      { latitude: 24.8003, longitude: 67.0002 },
      { stepIndex: 2, vertexIndex: 4 },
    );
    expect(early.remainingMeters).toBeGreaterThan(450);
    expect(late.remainingMeters).toBeLessThan(80);
    expect(late.vertexIndex).toBeGreaterThanOrEqual(5);
  });

  it('advances past a manoeuvre even when position updates skip the turn', () => {
    // Jump from the start straight to just before the final stretch.
    const jumped = progressAlongRoute(loopRoute, { latitude: 24.8, longitude: 67.00095 });
    expect(jumped.stepIndex).toBe(2);
  });
});

describe('maneuverKind', () => {
  it('groups Google maneuvers into a few arrows', () => {
    expect(maneuverKind('TURN_LEFT')).toBe('left');
    expect(maneuverKind('TURN_SLIGHT_RIGHT')).toBe('right');
    expect(maneuverKind('RAMP_LEFT')).toBe('left');
    expect(maneuverKind('UTURN_LEFT')).toBe('uturn');
    expect(maneuverKind('STRAIGHT')).toBe('straight');
    expect(maneuverKind('ROUNDABOUT_CLOCKWISE')).toBe('straight');
    expect(maneuverKind(null)).toBe('straight');
  });
});

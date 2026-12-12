import { useMemo, useRef } from 'react';

import { progressAlongRoute, type RouteProgress } from '@/lib/routeMath';
import type { Coordinate, RouteResult } from '@/types/smartpark';

/**
 * Progress along the active route from a live position. Progress only moves forward, and
 * starts over when a different route begins.
 */
export function useRouteProgress(
  route: RouteResult | null,
  position: Coordinate | null,
): RouteProgress | null {
  const memory = useRef({ route: null as RouteResult | null, stepIndex: 0, vertexIndex: 0 });
  const latitude = position?.latitude;
  const longitude = position?.longitude;

  return useMemo(() => {
    if (!route) return null;
    if (memory.current.route !== route) memory.current = { route, stepIndex: 0, vertexIndex: 0 };
    const progress = progressAlongRoute(
      route,
      latitude !== undefined && longitude !== undefined ? { latitude, longitude } : null,
      memory.current,
    );
    if (latitude !== undefined) {
      memory.current.stepIndex = progress.stepIndex;
      memory.current.vertexIndex = progress.vertexIndex;
    }
    return progress;
  }, [route, latitude, longitude]);
}

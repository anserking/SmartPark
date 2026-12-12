import { useCallback, useEffect, useRef, useState } from 'react';

import { getRoute } from '@/services/routes';
import { useNavigationStore } from '@/stores/navigationStore';
import type { Coordinate, VehicleType } from '@/types/smartpark';

type Route = Awaited<ReturnType<typeof getRoute>>;

/** What each leg of the trip turned out to be, kept for the arrival summary. */
export type TripLegs = {
  drive: { meters: number; seconds: number } | null;
  walk: { meters: number; seconds: number } | null;
  startedAt: number | null;
};

const noLegs = (): TripLegs => ({ drive: null, walk: null, startedAt: null });

/**
 * Requests the driving and walking routes for the active trip and guards against
 * stale responses (the user changing destination, cancelling, or leaving).
 */
export function useTripRoutes(sourceLocation: Coordinate | null) {
  const [isRouting, setIsRouting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [legs, setLegs] = useState<TripLegs>(noLegs);
  const request = useRef<AbortController | null>(null);

  const cancel = useCallback(() => {
    request.current?.abort();
    request.current = null;
    setIsRouting(false);
    setError(null);
  }, []);

  /** Forget the previous trip's legs; called when planning starts over. */
  const resetLegs = useCallback(() => setLegs(noLegs()), []);

  useEffect(() => () => request.current?.abort(), []);

  const requestRoute = useCallback(
    async (
      mode: VehicleType | 'walk',
      origin: Coordinate,
      destination: Coordinate,
      onSuccess: (route: Route) => void,
    ) => {
      const controller = new AbortController();
      request.current = controller;
      setIsRouting(true);
      setError(null);
      try {
        const route = await getRoute(mode, origin, destination, controller.signal);
        if (!controller.signal.aborted) onSuccess(route);
      } catch (cause) {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : 'Route request failed.');
        }
      } finally {
        if (request.current === controller) {
          request.current = null;
          setIsRouting(false);
        }
      }
    },
    [],
  );

  const startDriving = useCallback(() => {
    const { selectedDestination, selectedParking, vehicleType, startDriving } =
      useNavigationStore.getState();
    if (!sourceLocation || !selectedDestination || !selectedParking) {
      setError('Select a destination, parking spot, and starting location to start driving.');
      return;
    }
    const destinationId = selectedDestination.id;
    void requestRoute(
      vehicleType,
      { latitude: sourceLocation.latitude, longitude: sourceLocation.longitude },
      selectedParking.location,
      (route) => {
        if (useNavigationStore.getState().selectedDestination?.id === destinationId) {
          startDriving(route);
          setLegs({
            drive: { meters: route.distanceMeters, seconds: route.durationSeconds },
            walk: null,
            startedAt: Date.now(),
          });
        }
      },
    );
  }, [sourceLocation, requestRoute]);

  const startWalking = useCallback(() => {
    const { selectedDestination, selectedParking, startWalking } =
      useNavigationStore.getState();
    if (!selectedDestination || !selectedParking) {
      setError('Select a destination and parking spot first.');
      return;
    }
    const destinationId = selectedDestination.id;
    void requestRoute('walk', selectedParking.location, selectedDestination.location, (route) => {
      if (useNavigationStore.getState().selectedDestination?.id === destinationId) {
        startWalking(route);
        setLegs((previous) => ({
          ...previous,
          walk: { meters: route.distanceMeters, seconds: route.durationSeconds },
        }));
      }
    });
  }, [requestRoute]);

  /** Runs a store action, surfacing a guarded-transition failure as a message. */
  const runAction = useCallback((action: () => void) => {
    setError(null);
    try {
      action();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Navigation action failed.');
    }
  }, []);

  return { isRouting, error, legs, resetLegs, cancel, startDriving, startWalking, runAction };
}

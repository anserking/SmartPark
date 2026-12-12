import { z } from 'zod';

import { apiRequest } from '@/services/api';
import type {
  Coordinate,
  RouteResult,
  VehicleType,
} from '@/types/smartpark';

const coordinateSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

const routeResponseSchema: z.ZodType<RouteResult> = z.object({
  geometry: z.object({
    type: z.literal('LineString'),
    coordinates: z.array(z.tuple([z.number(), z.number()])).min(2),
  }),
  distanceMeters: z.number().finite().nonnegative(),
  durationSeconds: z.number().finite().nonnegative(),
  steps: z
    .array(
      z.object({
        instruction: z.string(),
        detail: z.string().nullable().optional(),
        maneuver: z.string().nullable(),
        distanceMeters: z.number().finite().nonnegative(),
        durationSeconds: z.number().finite().nonnegative().nullable(),
        start: coordinateSchema,
        end: coordinateSchema,
      }),
    )
    .optional(),
  trafficAware: z.boolean().optional(),
});

export async function getRoute(
  mode: VehicleType | 'walk',
  origin: Coordinate,
  destination: Coordinate,
  signal?: AbortSignal,
): Promise<RouteResult> {
  return apiRequest(
    `/api/routes/${mode}`,
    routeResponseSchema,
    {
      method: 'POST',
      body: JSON.stringify({ origin, destination }),
      signal,
    },
  );
}

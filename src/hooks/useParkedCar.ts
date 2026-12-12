import { useCallback, useSyncExternalStore } from 'react';

import {
  PARKED_CAR_KEY,
  createParkedCar,
  parseParkedCar,
  type ParkedCar,
} from '@/lib/parkedCar';
import type { Coordinate } from '@/types/smartpark';

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedCar: ParkedCar | null = null;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(PARKED_CAR_KEY);
  } catch {
    return null;
  }
}

// The snapshot must stay the same object until the stored text changes.
function getSnapshot(): ParkedCar | null {
  const raw = readRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedCar = parseParkedCar(raw, Date.now());
  }
  return cachedCar;
}

function write(value: ParkedCar | null): void {
  try {
    if (value) window.localStorage.setItem(PARKED_CAR_KEY, JSON.stringify(value));
    else window.localStorage.removeItem(PARKED_CAR_KEY);
  } catch {
    // Storage unavailable: the car is simply not remembered.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** The remembered parking spot, if one was saved in the last two days. */
export function useParkedCar() {
  const car = useSyncExternalStore(subscribe, getSnapshot, () => null);
  const save = useCallback(
    (location: Coordinate, note: string) => write(createParkedCar(location, note, Date.now())),
    [],
  );
  const clear = useCallback(() => write(null), []);
  return { car, save, clear };
}

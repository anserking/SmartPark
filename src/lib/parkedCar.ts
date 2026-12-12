/**
 * "Where did I park" memory, kept in this browser only. The record is the parking spot's
 * coordinates, an optional note the user typed, and when it was saved. It expires after two days
 * because a car is rarely left that long and place coordinates should not be kept indefinitely.
 */
import type { Coordinate } from '@/types/smartpark';

export type ParkedCar = {
  location: Coordinate;
  note: string;
  savedAt: number;
};

export const PARKED_CAR_KEY = 'smartpark.parked-car.v1';
export const PARKED_CAR_TTL_MS = 48 * 60 * 60 * 1000;
export const MAX_NOTE_LENGTH = 80;

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

/** Reads a stored record; anything malformed or expired is treated as no record. */
export function parseParkedCar(raw: string | null, now: number): ParkedCar | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<ParkedCar> | null;
    const location = data?.location;
    if (
      !data ||
      !location ||
      !isNumber(location.latitude) ||
      !isNumber(location.longitude) ||
      Math.abs(location.latitude) > 90 ||
      Math.abs(location.longitude) > 180 ||
      !isNumber(data.savedAt) ||
      now - data.savedAt > PARKED_CAR_TTL_MS ||
      data.savedAt > now + 60_000
    ) {
      return null;
    }
    return {
      location: { latitude: location.latitude, longitude: location.longitude },
      note: typeof data.note === 'string' ? data.note.slice(0, MAX_NOTE_LENGTH) : '',
      savedAt: data.savedAt,
    };
  } catch {
    return null;
  }
}

export function createParkedCar(location: Coordinate, note: string, now: number): ParkedCar {
  return {
    location: { latitude: location.latitude, longitude: location.longitude },
    note: note.trim().slice(0, MAX_NOTE_LENGTH),
    savedAt: now,
  };
}

/** "just now", "35 min ago", "3 h ago", "yesterday". */
export function describeAge(savedAt: number, now: number): string {
  const minutes = Math.max(0, Math.round((now - savedAt) / 60_000));
  if (minutes < 2) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours} h ago` : 'yesterday';
}

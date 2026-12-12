import { useState } from 'react';
import { CarFront, Check } from 'lucide-react';

import { useParkedCar } from '@/hooks/useParkedCar';
import { distanceMeters } from '@/lib/routeMath';
import { MAX_NOTE_LENGTH } from '@/lib/parkedCar';
import type { Coordinate } from '@/types/smartpark';

/** Remembers where the car is, with an optional note, so it can be found later. */
export default function ParkedCarControl({ location }: { location: Coordinate }) {
  const { car, save, clear } = useParkedCar();
  const [note, setNote] = useState('');
  const savedHere = car !== null && distanceMeters(car.location, location) < 5;

  if (savedHere) {
    return (
      <div className="sp-parked-car is-saved" role="status">
        <Check aria-hidden="true" />
        <span>
          Saved: you can find your car from the home screen
          {car.note ? ` (${car.note})` : ''}.
        </span>
        <button type="button" className="sp-text-action" onClick={clear}>
          Remove
        </button>
      </div>
    );
  }

  return (
    <form
      className="sp-parked-car"
      onSubmit={(event) => {
        event.preventDefault();
        save(location, note);
        setNote('');
      }}
    >
      <label htmlFor="parked-car-note">Where did you leave the car?</label>
      <div className="sp-parked-car-row">
        <input
          id="parked-car-note"
          className="sp-input sp-input--compact"
          value={note}
          maxLength={MAX_NOTE_LENGTH}
          placeholder="Optional note: level, landmark"
          onChange={(event) => setNote(event.target.value)}
        />
        <button type="submit" className="sp-chip">
          <CarFront aria-hidden="true" />
          Save my parked car
        </button>
      </div>
    </form>
  );
}

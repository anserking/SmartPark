import { CarFront } from 'lucide-react';

import { describeAge, type ParkedCar } from '@/lib/parkedCar';
import { googleMapsDirectionsUrl } from '@/lib/mapsLinks';

type Props = {
  car: ParkedCar;
  onShow: () => void;
  onClear: () => void;
};

/** Home-screen shortcut back to the saved parking spot. */
export default function FindMyCarCard({ car, onShow, onClear }: Props) {
  return (
    <section className="sp-car-card" aria-label="Your parked car">
      <span className="sp-car-card-icon" aria-hidden="true">
        <CarFront />
      </span>
      <div className="sp-car-card-body">
        <p className="sp-car-card-title">Your parked car</p>
        <p className="sp-car-card-meta">
          Saved {describeAge(car.savedAt, Date.now())}
          {car.note ? ` · ${car.note}` : ''}
        </p>
        <div className="sp-car-card-actions">
          <button type="button" className="sp-chip" onClick={onShow}>
            Show on map
          </button>
          <a
            className="sp-chip"
            href={googleMapsDirectionsUrl({ destination: car.location, mode: 'walk' })}
            target="_blank"
            rel="noopener noreferrer"
          >
            Walk to it
          </a>
          <button type="button" className="sp-text-action" onClick={onClear}>
            Clear
          </button>
        </div>
      </div>
    </section>
  );
}

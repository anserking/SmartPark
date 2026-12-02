import { Car, Navigation } from 'lucide-react';

import type { ParkingFacility, VehicleType } from '@/types/smartpark';

type Props = {
  vehicleType: VehicleType;
  onVehicleChange: (vehicle: VehicleType) => void;
  selectedParking: ParkingFacility | null;
  hasStartingPoint: boolean;
  isRouting: boolean;
  onStartDriving: () => void;
};

/** Always-visible footer of the parking sheet: vehicle choice and the primary action. */
export default function ParkingActions({
  vehicleType,
  onVehicleChange,
  selectedParking,
  hasStartingPoint,
  isRouting,
  onStartDriving,
}: Props) {
  return (
    <div className="sp-action-area">
      {selectedParking ? (
        <p className="sp-selected-summary">
          <span className="sp-selected-dot" aria-hidden="true" />
          <span>
            Parking at <strong>{selectedParking.name || 'selected parking'}</strong>
          </span>
        </p>
      ) : (
        <p className="sp-action-hint">Select a parking place to continue.</p>
      )}
      {selectedParking && !hasStartingPoint && (
        <p role="alert" className="sp-action-hint sp-action-hint--warning">
          Choose a starting location to get directions.
        </p>
      )}
      <div className="sp-action-row">
        <div className="sp-mode-switch" role="group" aria-label="Vehicle type">
          <button
            type="button"
            aria-pressed={vehicleType === 'car'}
            onClick={() => onVehicleChange('car')}
          >
            <Car aria-hidden="true" />
            Car
          </button>
          <button
            type="button"
            aria-pressed={vehicleType === 'bike'}
            onClick={() => onVehicleChange('bike')}
          >
            Bike
          </button>
        </div>
        <button
          type="button"
          className="sp-primary-action"
          disabled={!selectedParking || !hasStartingPoint || isRouting}
          onClick={onStartDriving}
        >
          {isRouting ? 'Finding route…' : 'Start driving'}
          <Navigation aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

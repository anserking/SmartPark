import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';

import SmartParkMap from '@/components/GoogleSmartParkMap';
import type { SourceSelection } from '@/components/SourceLocationSearch';
import JourneyGuidance from '@/components/trip/JourneyGuidance';
import ParkingActions from '@/components/trip/ParkingActions';
import ParkingResults from '@/components/trip/ParkingResults';
import TripPlanner from '@/components/trip/TripPlanner';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useElementHeight, useMediaQuery } from '@/hooks/useLayout';
import { useTripRoutes } from '@/hooks/useTripRoutes';
import { getParkingRecommendations } from '@/services/parkingRecommendations';
import { useNavigationStore } from '@/stores/navigationStore';
import type { Coordinate, ParkingFacility, ParkingRecommendation } from '@/types/smartpark';
import '@/styles/dashboard.css';

export default function DashboardPage() {
  const { position, isLoading: locationLoading, error: locationError } = useGeolocation();
  const [selectedSpot, setSelectedSpot] = useState<ParkingRecommendation | null>(null);
  const [sourceSelection, setSourceSelection] = useState<SourceSelection | null>(null);
  const [pickingSourceOnMap, setPickingSourceOnMap] = useState(false);
  const [sheetExpanded, setSheetExpanded] = useState(false);

  const setCurrentLocation = useNavigationStore((state) => state.setCurrentLocation);
  const selectedDestination = useNavigationStore((state) => state.selectedDestination);
  const selectedParking = useNavigationStore((state) => state.selectedParking);
  const status = useNavigationStore((state) => state.status);
  const vehicleType = useNavigationStore((state) => state.vehicleType);
  const drivingRoute = useNavigationStore((state) => state.drivingRoute);
  const walkingRoute = useNavigationStore((state) => state.walkingRoute);
  const selectParking = useNavigationStore((state) => state.selectParking);
  const selectVehicleType = useNavigationStore((state) => state.selectVehicleType);
  const confirmParking = useNavigationStore((state) => state.confirmParking);
  const completeJourney = useNavigationStore((state) => state.completeJourney);
  const clearDestination = useNavigationStore((state) => state.clearDestination);

  const sourceLocation = sourceSelection?.location ?? position;
  const trip = useTripRoutes(sourceLocation);
  const tripLocked = status !== 'idle' && status !== 'destination_selected';

  const searchBias = useMemo(
    () => (position ? { latitude: position.latitude, longitude: position.longitude } : undefined),
    [position],
  );

  useEffect(() => {
    setCurrentLocation(
      position ? { latitude: position.latitude, longitude: position.longitude } : null,
    );
  }, [position, setCurrentLocation]);

  // A new destination or vehicle starts planning over.
  const cancelTrip = trip.cancel;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the identity of the destination or vehicle is the trigger
  useEffect(() => {
    cancelTrip();
    setSelectedSpot(null);
    setSheetExpanded(false);
  }, [selectedDestination?.id, vehicleType, cancelTrip]);

  const {
    data: spots,
    isLoading: spotsLoading,
    error: spotsError,
  } = useQuery({
    queryKey: [
      'parkingRecommendations',
      selectedDestination?.id,
      selectedDestination?.name,
      selectedDestination?.location.latitude,
      selectedDestination?.location.longitude,
      vehicleType,
      sourceLocation?.latitude,
      sourceLocation?.longitude,
    ],
    queryFn: ({ signal }) =>
      selectedDestination
        ? getParkingRecommendations(
            selectedDestination.location,
            selectedDestination.name,
            vehicleType,
            sourceLocation,
            signal,
          )
        : [],
    enabled: !!selectedDestination,
  });

  const handleSelectSpot = (spot: ParkingRecommendation) => {
    if (status !== 'idle' && status !== 'destination_selected') return;
    setSelectedSpot(spot);
    if (!selectedDestination || status !== 'destination_selected') return;
    const facility: ParkingFacility = {
      id: spot.id,
      name: spot.name || `${spot.parkingType.replace(/_/g, ' ')} parking`,
      address: spot.address,
      location: { latitude: spot.location.latitude, longitude: spot.location.longitude },
      parkingType: spot.parkingType,
      hourlyFee: spot.hourlyFee,
      supportsCar: spot.supportsCar,
      supportsBike: spot.supportsBike,
      availabilityStatus: spot.availabilityStatus,
      verificationStatus: spot.verificationStatus,
    };
    trip.runAction(() => selectParking(facility));
  };

  const handleResetJourney = () => {
    trip.cancel();
    setSelectedSpot(null);
    setPickingSourceOnMap(false);
    clearDestination();
  };

  // Phone layout: the planner floats over the map and the sheet is docked below it.
  // Measuring both keeps routes framed in the visible part of the map and keeps the
  // Google logo above the sheet instead of underneath it.
  const isStacked = useMediaQuery('(max-width: 1023px)');
  const plannerRef = useRef<HTMLElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const plannerHeight = useElementHeight(plannerRef, isStacked);
  const sheetHeight = useElementHeight(sheetRef, selectedDestination?.id ?? null);
  const stageStyle = isStacked
    ? ({ '--sp-sheet-height': `${sheetHeight}px` } as CSSProperties)
    : undefined;

  const pickingSource =
    pickingSourceOnMap && (status === 'idle' || status === 'destination_selected');
  const handleMapClick = pickingSource
    ? (location: Coordinate) => {
        setSourceSelection({ name: 'Pinned location', location });
        setPickingSourceOnMap(false);
      }
    : undefined;

  return (
    <div className="sp-experience" style={stageStyle}>
      <div className="sp-map-stage">
        <SmartParkMap
          userLocation={sourceLocation ?? null}
          parkingFacilities={spots ?? []}
          selectedSpotId={selectedSpot?.id ?? null}
          onSelectSpot={handleSelectSpot}
          sourceName={sourceSelection?.name ?? 'Your location'}
          onMapClick={handleMapClick}
          topInset={isStacked ? plannerHeight + 12 : 0}
        />
      </div>

      <TripPlanner
        ref={plannerRef}
        active={!!selectedDestination}
        locked={tripLocked}
        currentLocation={position ?? null}
        locationLoading={locationLoading}
        locationUnavailable={!!locationError}
        searchBias={searchBias}
        sourceSelection={sourceSelection}
        onSourceSelect={(source) => {
          setSourceSelection(source);
          setPickingSourceOnMap(false);
        }}
        pickingOnMap={pickingSourceOnMap}
        onToggleMapPick={() => setPickingSourceOnMap((value) => !value)}
      />

      {!selectedDestination && (
        <section className="sp-empty-guide" aria-label="How SmartPark works">
          <p className="sp-eyebrow">YOUR LAST MILE, SORTED</p>
          <h2>From destination to parking in a few taps.</h2>
          <ol>
            <li><span>01</span><p>Search the place you’re going.</p></li>
            <li><span>02</span><p>Choose parking close to its entrance.</p></li>
            <li><span>03</span><p>Drive there, park, and finish on foot.</p></li>
          </ol>
          <p className="sp-guide-credit">Parking places and routes powered by Google Maps.</p>
        </section>
      )}

      {selectedDestination && (
        <aside
          ref={sheetRef}
          aria-label="Parking and journey"
          className={`sp-sheet${sheetExpanded ? ' sp-sheet--expanded' : ''}${status !== 'destination_selected' ? ' sp-sheet--guidance' : ''}`}
        >
          <button
            type="button"
            className="sp-sheet-handle"
            aria-label={sheetExpanded ? 'Show less of the parking sheet' : 'Expand parking sheet'}
            aria-expanded={sheetExpanded}
            onClick={() => setSheetExpanded((value) => !value)}
          >
            <span />
          </button>

          {status === 'destination_selected' ? (
            <>
              <ParkingResults
                destinationName={selectedDestination.name}
                spots={spots}
                loading={spotsLoading}
                error={spotsError}
                selectedSpotId={selectedSpot?.id ?? null}
                onSelect={handleSelectSpot}
              />
              <ParkingActions
                vehicleType={vehicleType}
                onVehicleChange={(vehicle) => trip.runAction(() => selectVehicleType(vehicle))}
                selectedParking={selectedParking}
                hasStartingPoint={!!sourceLocation}
                isRouting={trip.isRouting}
                onStartDriving={trip.startDriving}
              />
            </>
          ) : (
            status !== 'idle' && (
              <JourneyGuidance
                status={status}
                destination={selectedDestination}
                selectedParking={selectedParking}
                drivingRoute={drivingRoute}
                walkingRoute={walkingRoute}
                isRouting={trip.isRouting}
                onParked={() => trip.runAction(confirmParking)}
                onStartWalking={trip.startWalking}
                onArrived={() => trip.runAction(completeJourney)}
                onReset={handleResetJourney}
              />
            )
          )}

          {trip.error && (
            <p role="alert" className="sp-action-error">
              {trip.error}
            </p>
          )}
          {status !== 'arrived' && (
            <button
              type="button"
              className="sp-cancel-action"
              disabled={trip.isRouting}
              onClick={handleResetJourney}
            >
              Cancel trip
            </button>
          )}
        </aside>
      )}
    </div>
  );
}

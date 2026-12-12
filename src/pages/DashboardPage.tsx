import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PanelLeftOpen } from 'lucide-react';

import type { DestinationSeed } from '@/components/DestinationSearch';
import SmartParkMap from '@/components/GoogleSmartParkMap';
import type { SourceSelection } from '@/components/SourceLocationSearch';
import BottomSheet, { type SheetHeights, type SheetSnap } from '@/components/trip/BottomSheet';
import FindMyCarCard from '@/components/trip/FindMyCarCard';
import JourneyGuidance from '@/components/trip/JourneyGuidance';
import NextStepBanner from '@/components/trip/NextStepBanner';
import MobileTripBar from '@/components/trip/MobileTripBar';
import ParkingActions from '@/components/trip/ParkingActions';
import { ParkingHeading, ParkingList } from '@/components/trip/ParkingResults';
import RouteEditor from '@/components/trip/RouteEditor';
import type { RouteFieldsProps } from '@/components/trip/RouteFields';
import TripPlanner from '@/components/trip/TripPlanner';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useParkedCar } from '@/hooks/useParkedCar';
import { useRouteProgress } from '@/hooks/useRouteProgress';
import { useElementHeight, useMediaQuery, useViewportHeight } from '@/hooks/useLayout';
import { useTripRoutes } from '@/hooks/useTripRoutes';
import { distanceMeters } from '@/lib/routeMath';
import {
  availableSorts,
  bestMatch,
  filterOpenNow,
  hasOpeningHours,
  sortSpots,
  type SortMode,
} from '@/lib/parkingView';
import {
  DEFAULT_RADIUS_METERS,
  WIDE_RADIUS_METERS,
  getParkingRecommendations,
} from '@/services/parkingRecommendations';
import { useNavigationStore } from '@/stores/navigationStore';
import type {
  Coordinate,
  Destination,
  ParkingFacility,
  ParkingRecommendation,
} from '@/types/smartpark';
import '@/styles/dashboard.css';

// Tall enough for the heading and the always-visible action footer.
const PEEK_HEIGHT = 212;
// Close enough to ask whether the user has parked. Never assumed: confirmation stays manual.
const NEAR_PARKING_METERS = 60;

export default function DashboardPage() {
  const { position, isLoading: locationLoading, error: locationError } = useGeolocation();
  const [selectedSpot, setSelectedSpot] = useState<ParkingRecommendation | null>(null);
  const [highlightedSpotId, setHighlightedSpotId] = useState<string | null>(null);
  const [sourceSelection, setSourceSelection] = useState<SourceSelection | null>(null);
  const [pickingSourceOnMap, setPickingSourceOnMap] = useState(false);
  const [snap, setSnap] = useState<SheetSnap>('half');
  const [editingRoute, setEditingRoute] = useState(false);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [destinationSeed, setDestinationSeed] = useState<DestinationSeed | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>('closest');
  const [openNowOnly, setOpenNowOnly] = useState(false);
  const [radiusMeters, setRadiusMeters] = useState(DEFAULT_RADIUS_METERS);
  const [dismissedNear, setDismissedNear] = useState(false);
  const [focusRequest, setFocusRequest] = useState<{ location: Coordinate; nonce: number } | null>(null);

  const setCurrentLocation = useNavigationStore((state) => state.setCurrentLocation);
  const selectedDestination = useNavigationStore((state) => state.selectedDestination);
  const selectedParking = useNavigationStore((state) => state.selectedParking);
  const status = useNavigationStore((state) => state.status);
  const vehicleType = useNavigationStore((state) => state.vehicleType);
  const drivingRoute = useNavigationStore((state) => state.drivingRoute);
  const walkingRoute = useNavigationStore((state) => state.walkingRoute);
  const selectDestination = useNavigationStore((state) => state.selectDestination);
  const selectParking = useNavigationStore((state) => state.selectParking);
  const selectVehicleType = useNavigationStore((state) => state.selectVehicleType);
  const confirmParking = useNavigationStore((state) => state.confirmParking);
  const completeJourney = useNavigationStore((state) => state.completeJourney);
  const clearDestination = useNavigationStore((state) => state.clearDestination);

  const sourceLocation = sourceSelection?.location ?? position;
  const sourceLabel = sourceSelection?.name ?? (position ? 'Your location' : null);
  const trip = useTripRoutes(sourceLocation);
  const tripLocked = status !== 'idle' && status !== 'destination_selected';
  const planning = status === 'destination_selected';
  const { car: parkedCar, clear: clearParkedCar } = useParkedCar();

  // Live guidance only follows the real device position. A pinned start is not where the
  // traveller is, so progress then describes the planned route from its start.
  const livePosition = !sourceSelection && position ? position : null;
  const activeRoute = status === 'driving' ? drivingRoute : status === 'walking' ? walkingRoute : null;
  const progress = useRouteProgress(activeRoute, livePosition);
  const nearParking =
    status === 'driving' &&
    !dismissedNear &&
    !!livePosition &&
    !!selectedParking &&
    distanceMeters(livePosition, selectedParking.location) < NEAR_PARKING_METERS;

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
  const resetLegs = trip.resetLegs;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the identity of the destination or vehicle is the trigger
  useEffect(() => {
    cancelTrip();
    setSelectedSpot(null);
    setHighlightedSpotId(null);
    setSnap('half');
    setEditingRoute(false);
    setSortMode('closest');
    setOpenNowOnly(false);
    setRadiusMeters(DEFAULT_RADIUS_METERS);
    setDismissedNear(false);
    resetLegs();
  }, [selectedDestination?.id, vehicleType, cancelTrip, resetLegs]);

  const {
    data: spots,
    isLoading: spotsLoading,
    error: spotsError,
    refetch: refetchSpots,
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
      radiusMeters,
    ],
    queryFn: ({ signal }) =>
      selectedDestination
        ? getParkingRecommendations(
            selectedDestination.location,
            selectedDestination.name,
            vehicleType,
            sourceLocation,
            signal,
            radiusMeters,
          )
        : [],
    enabled: !!selectedDestination,
  });

  // What the list and the map show, in one order, so map pins carry the same numbers as the cards.
  const allSpots = useMemo(() => spots ?? [], [spots]);
  const sorts = useMemo(() => availableSorts(allSpots), [allSpots]);
  const activeSort = sorts.includes(sortMode) ? sortMode : 'closest';
  const canFilterOpen = useMemo(() => hasOpeningHours(allSpots), [allSpots]);
  const visibleSpots = useMemo(() => {
    const sorted = sortSpots(allSpots, activeSort);
    return openNowOnly && canFilterOpen ? filterOpenNow(sorted) : sorted;
  }, [allSpots, activeSort, openNowOnly, canFilterOpen]);
  const best = useMemo(() => bestMatch(allSpots), [allSpots]);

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

  const canSwap = !!selectedDestination && !!sourceLocation;
  // The start becomes the destination and the destination becomes the start.
  const handleSwap = () => {
    if (!selectedDestination || !sourceLocation || !sourceLabel) return;
    const start = {
      latitude: sourceLocation.latitude,
      longitude: sourceLocation.longitude,
    };
    const newDestination: Destination = {
      id: `pin:${start.latitude.toFixed(5)},${start.longitude.toFixed(5)}`,
      name: sourceLabel,
      category: null,
      address: null,
      location: start,
    };
    setSourceSelection({
      name: selectedDestination.name,
      location: selectedDestination.location,
    });
    selectDestination(newDestination);
  };

  const handlePickCategory = (query: string) => {
    setDestinationSeed((previous) => ({ text: query, nonce: (previous?.nonce ?? 0) + 1 }));
  };

  // Phone layout: the route bar floats over the map and the sheet is docked below it.
  // The map ends where the docked sheet begins, so the Google logo is never covered and
  // routes are framed in the visible part of the map.
  const isStacked = useMediaQuery('(max-width: 1023px)');
  const viewportHeight = useViewportHeight();
  const heights: SheetHeights = useMemo(
    () => ({
      peek: PEEK_HEIGHT,
      half: Math.round(viewportHeight * 0.46),
      full: Math.round(viewportHeight * 0.88),
    }),
    [viewportHeight],
  );
  const topBarRef = useRef<HTMLElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const topBarHeight = useElementHeight(topBarRef, `${isStacked}-${selectedDestination?.id ?? ''}`);
  const fittedSheetHeight = useElementHeight(sheetRef, `${selectedDestination?.id ?? ''}-${planning}`);
  // The full-height sheet covers the map, so the map never needs to shrink past half height.
  const mapBottom = !isStacked
    ? 0
    : planning
      ? Math.min(heights[snap], heights.half)
      : fittedSheetHeight;
  const stageStyle = isStacked
    ? ({ '--sp-sheet-height': `${mapBottom}px` } as CSSProperties)
    : undefined;

  const pickingSource =
    pickingSourceOnMap && (status === 'idle' || status === 'destination_selected');
  const handleMapClick = pickingSource
    ? (location: Coordinate) => {
        setSourceSelection({ name: 'Pinned location', location });
        setPickingSourceOnMap(false);
      }
    : undefined;

  const fieldProps: RouteFieldsProps = {
    locked: tripLocked,
    currentLocation: position ?? null,
    locationLoading,
    locationUnavailable: !!locationError,
    searchBias,
    sourceSelection,
    onSourceSelect: (source) => {
      setSourceSelection(source);
      setPickingSourceOnMap(false);
    },
    pickingOnMap: pickingSourceOnMap,
    onToggleMapPick: () => {
      setPickingSourceOnMap((value) => !value);
      // Leave the editor so the map is reachable for pinning.
      setEditingRoute(false);
    },
    canSwap,
    onSwap: handleSwap,
    showCategories: !selectedDestination,
    onPickCategory: handlePickCategory,
    destinationSeed,
  };

  const carCard =
    parkedCar && status === 'idle' ? (
      <FindMyCarCard
        car={parkedCar}
        onShow={() =>
          setFocusRequest((previous) => ({
            location: parkedCar.location,
            nonce: (previous?.nonce ?? 0) + 1,
          }))
        }
        onClear={clearParkedCar}
      />
    ) : null;
  const navigating = status === 'driving' || status === 'walking';
  const topExtra =
    navigating && activeRoute && progress ? (
      <NextStepBanner route={activeRoute} progress={progress} live={!!livePosition} />
    ) : (
      carCard
    );

  const errorMessage = trip.error && (
    <p role="alert" className="sp-action-error">
      {trip.error}
    </p>
  );
  const cancelButton = status !== 'arrived' && (
    <button
      type="button"
      className="sp-cancel-action"
      disabled={trip.isRouting}
      onClick={handleResetJourney}
    >
      Cancel trip
    </button>
  );

  return (
    <div
      className={`sp-experience${panelCollapsed && !isStacked ? ' sp-experience--collapsed' : ''}`}
      style={stageStyle}
    >
      <div className="sp-map-stage">
        <SmartParkMap
          userLocation={sourceLocation ?? null}
          parkingFacilities={visibleSpots}
          selectedSpotId={selectedSpot?.id ?? null}
          onSelectSpot={handleSelectSpot}
          sourceName={sourceSelection?.name ?? 'Your location'}
          onMapClick={handleMapClick}
          highlightedSpotId={highlightedSpotId}
          liveLocation={livePosition}
          carLocation={status === 'idle' ? (parkedCar?.location ?? null) : null}
          focusRequest={focusRequest}
          topInset={isStacked ? topBarHeight + 8 : 0}
        />
      </div>

      {isStacked ? (
        <MobileTripBar
          ref={topBarRef}
          destination={selectedDestination}
          sourceLabel={sourceLabel}
          locked={tripLocked}
          searchBias={searchBias}
          destinationSeed={destinationSeed}
          onEditRoute={() => setEditingRoute(true)}
          onCancel={handleResetJourney}
          onPickCategory={handlePickCategory}
        >
          {topExtra}
        </MobileTripBar>
      ) : (
        <TripPlanner
          {...fieldProps}
          compact={!!selectedDestination}
          onCollapse={() => setPanelCollapsed(true)}
        />
      )}

      {isStacked && editingRoute && (
        <RouteEditor {...fieldProps} onClose={() => setEditingRoute(false)} />
      )}

      {!isStacked && panelCollapsed && (
        <button
          type="button"
          className="sp-panel-reveal"
          onClick={() => setPanelCollapsed(false)}
          aria-label="Show the side panel"
        >
          <PanelLeftOpen aria-hidden="true" />
          Show panel
        </button>
      )}

      {/* The intro is focusable so keyboard users can scroll it when the window is short. */}
      {!isStacked && !selectedDestination && (
        <section className="sp-empty-guide" aria-label="How SmartPark works" tabIndex={0}>
          {carCard}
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
        <BottomSheet
          ref={sheetRef}
          label="Parking and journey"
          draggable={isStacked}
          snap={snap}
          onSnapChange={setSnap}
          heights={heights}
          fitContent={!planning}
          header={
            planning ? (
              <ParkingHeading
                destination={selectedDestination}
                count={spotsLoading || spotsError ? null : allSpots.length}
              />
            ) : undefined
          }
          footer={
            planning ? (
              <>
                {errorMessage}
                <ParkingActions
                  vehicleType={vehicleType}
                  onVehicleChange={(vehicle) => trip.runAction(() => selectVehicleType(vehicle))}
                  selectedParking={selectedParking}
                  hasStartingPoint={!!sourceLocation}
                  isRouting={trip.isRouting}
                  onStartDriving={trip.startDriving}
                />
                {!isStacked && cancelButton}
              </>
            ) : (
              <>
                {errorMessage}
                {cancelButton}
              </>
            )
          }
        >
          {planning ? (
            <ParkingList
              key={selectedDestination.id}
              spots={visibleSpots}
              totalCount={allSpots.length}
              loading={spotsLoading}
              error={spotsError}
              onRetry={() => void refetchSpots()}
              selectedSpotId={selectedSpot?.id ?? null}
              onSelect={handleSelectSpot}
              onHighlight={setHighlightedSpotId}
              best={best}
              sorts={sorts}
              sortMode={activeSort}
              onSortChange={setSortMode}
              canFilterOpen={canFilterOpen}
              openNowOnly={openNowOnly}
              onToggleOpenNow={() => setOpenNowOnly((value) => !value)}
              radiusMeters={radiusMeters}
              onWiden={
                radiusMeters < WIDE_RADIUS_METERS ? () => setRadiusMeters(WIDE_RADIUS_METERS) : null
              }
            />
          ) : (
            status !== 'idle' && (
              <JourneyGuidance
                status={status}
                destination={selectedDestination}
                selectedParking={selectedParking}
                vehicleType={vehicleType}
                route={activeRoute}
                progress={progress}
                live={!!livePosition}
                origin={sourceLocation ?? null}
                legs={trip.legs}
                nearParking={nearParking}
                isRouting={trip.isRouting}
                showBanner={!isStacked}
                onParked={() => trip.runAction(confirmParking)}
                onNotYet={() => setDismissedNear(true)}
                onStartWalking={trip.startWalking}
                onArrived={() => trip.runAction(completeJourney)}
                onReset={handleResetJourney}
              />
            )
          )}
        </BottomSheet>
      )}
    </div>
  );
}

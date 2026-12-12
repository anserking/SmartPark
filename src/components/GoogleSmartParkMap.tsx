import { useEffect, useRef, useState } from 'react';
import { useTheme } from 'next-themes';
import { Layers, LocateFixed, Minus, Plus } from 'lucide-react';

import {
  createCarPin,
  createDestinationPin,
  createParkingPin,
  createUserPin,
  type UserMode,
} from '@/components/map/pins';
import {
  DEFAULT_MAP_CENTER,
  MAP_ID,
  loadMapLibraries,
  type MapLibraries,
} from '@/lib/googleMaps';
import { formatDistance } from '@/lib/format';
import { useNavigationStore } from '@/stores/navigationStore';
import type { Coordinate, ParkingRecommendation } from '@/types/smartpark';
import '@/styles/map.css';

const FRAME_PADDING = 40;
const MAX_FRAME_ZOOM = 17;
const MAX_ROUTE_ZOOM = 18;
// Roughly 200 m. Smaller GPS drift never re-centres the map under the user's finger.
const RECENTER_THRESHOLD_DEGREES = 0.002;

const point = (location: Coordinate): google.maps.LatLngLiteral => ({
  lat: location.latitude,
  lng: location.longitude,
});

const cssVariable = (name: string, fallback: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

type Props = {
  userLocation: Coordinate | null;
  sourceName?: string;
  parkingFacilities: ParkingRecommendation[];
  selectedSpotId: string | null;
  onSelectSpot: (spot: ParkingRecommendation) => void;
  onMapClick?: (location: Coordinate) => void;
  /** Parking option hovered or focused in the list; its pin is emphasised. */
  highlightedSpotId?: string | null;
  /** Live device position, used to move the traveller and follow them while navigating. */
  liveLocation?: Coordinate | null;
  /** Where the saved car is parked, drawn on the home screen. */
  carLocation?: Coordinate | null;
  /** Asks the map to move to a place, for example "Show on map" for the parked car. */
  focusRequest?: { location: Coordinate; nonce: number } | null;
  /** Pixels at the top of the map covered by floating UI; routes are framed below it. */
  topInset?: number;
};

export default function GoogleSmartParkMap({
  userLocation,
  sourceName,
  parkingFacilities,
  selectedSpotId,
  onSelectSpot,
  onMapClick,
  highlightedSpotId = null,
  liveLocation = null,
  carLocation = null,
  focusRequest = null,
  topInset = 0,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [libraries, setLibraries] = useState<MapLibraries | null>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [satellite, setSatellite] = useState(false);
  const satelliteRef = useRef(satellite);
  satelliteRef.current = satellite;
  const pinElementsRef = useRef(new Map<string, HTMLElement>());
  const [following, setFollowing] = useState(true);
  const followZoomedRef = useRef(false);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  const viewRef = useRef({ center: DEFAULT_MAP_CENTER, zoom: 13 });
  const topInsetRef = useRef(topInset);
  topInsetRef.current = topInset;
  const onSelectSpotRef = useRef(onSelectSpot);
  onSelectSpotRef.current = onSelectSpot;
  const appliedDestinationRef = useRef<string | null>(null);
  const lastCenteredRef = useRef<Coordinate | null>(null);

  const selectedDestination = useNavigationStore((state) => state.selectedDestination);
  const selectedParking = useNavigationStore((state) => state.selectedParking);
  const status = useNavigationStore((state) => state.status);
  const vehicleType = useNavigationStore((state) => state.vehicleType);
  const route = useNavigationStore((state) =>
    state.status === 'walking' ? state.walkingRoute : state.drivingRoute,
  );
  const destinationId = selectedDestination?.id ?? null;
  // Vehicle while driving, walker once parked; a plain dot while still planning.
  const userMode: UserMode =
    status === 'driving'
      ? vehicleType
      : status === 'parked' || status === 'walking' || status === 'arrived'
        ? 'walk'
        : 'idle';

  useEffect(() => {
    let cancelled = false;
    loadMapLibraries()
      .then((loaded) => {
        if (!cancelled) setLibraries(loaded);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Map unavailable.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Google fixes the colour scheme when a map is created, so a theme change builds a
  // fresh map at the same view. Overlay effects below follow the `map` state.
  useEffect(() => {
    if (!libraries || !hostRef.current) return;
    const element = document.createElement('div');
    element.className = 'sp-map-canvas';
    element.setAttribute('role', 'region');
    element.setAttribute('aria-label', 'Map of destination and parking');
    hostRef.current.append(element);
    const instance = new libraries.maps.Map(element, {
      center: viewRef.current.center,
      zoom: viewRef.current.zoom,
      mapId: MAP_ID,
      colorScheme: isDark
        ? libraries.core.ColorScheme.DARK
        : libraries.core.ColorScheme.LIGHT,
      mapTypeId: satelliteRef.current ? 'hybrid' : 'roadmap',
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      zoomControl: false,
      cameraControl: false,
      clickableIcons: false,
    });
    setMap(instance);
    return () => {
      // Carry the live view over to the replacement map.
      const center = instance.getCenter();
      const zoom = instance.getZoom();
      if (center && zoom !== undefined) viewRef.current = { center: center.toJSON(), zoom };
      setMap(null);
      element.remove();
    };
  }, [libraries, isDark]);

  useEffect(() => {
    map?.setMapTypeId(satellite ? 'hybrid' : 'roadmap');
  }, [map, satellite]);

  useEffect(() => {
    if (!map) return;
    map.setOptions({ draggableCursor: onMapClick ? 'crosshair' : null });
    if (!onMapClick) return;
    const listener = map.addListener('click', (event: google.maps.MapMouseEvent) => {
      if (event.latLng) {
        onMapClick({ latitude: event.latLng.lat(), longitude: event.latLng.lng() });
      }
    });
    return () => listener.remove();
  }, [map, onMapClick]);

  // Move the camera when the destination changes, not on every location update.
  // The destination is centred in the part of the map not covered by the planner.
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the destination id: the camera moves only when the destination changes
  useEffect(() => {
    if (!map || appliedDestinationRef.current === destinationId) return;
    appliedDestinationRef.current = destinationId;
    if (selectedDestination) {
      map.setZoom(16);
      map.setCenter(point(selectedDestination.location));
      map.panBy(0, -topInsetRef.current / 2);
    } else if (userLocation) {
      map.panTo(point(userLocation));
      map.setZoom(14);
    }
  }, [map, destinationId]);

  // When results arrive, frame the destination together with its parking options.
  const spotKey = parkingFacilities.map((spot) => spot.id).join('|');
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on destinationId and spotKey so the view refits only when the result set changes
  useEffect(() => {
    if (!map || !libraries || !selectedDestination || status !== 'destination_selected') return;
    if (parkingFacilities.length === 0) return;
    const bounds = new libraries.core.LatLngBounds();
    bounds.extend(point(selectedDestination.location));
    for (const spot of parkingFacilities) bounds.extend(point(spot.location));
    map.fitBounds(bounds, {
      top: topInsetRef.current + FRAME_PADDING,
      right: FRAME_PADDING,
      bottom: FRAME_PADDING,
      left: FRAME_PADDING,
    });
    // A tight cluster must not zoom past street level.
    const once = libraries.core.event.addListenerOnce(map, 'idle', () => {
      if ((map.getZoom() ?? 0) > MAX_FRAME_ZOOM) map.setZoom(MAX_FRAME_ZOOM);
    });
    return () => once.remove();
  }, [map, libraries, destinationId, spotKey, status]);

  // Before a destination exists, follow the starting point only on a meaningful move.
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on coordinates so GPS jitter below the threshold does not move the map
  useEffect(() => {
    if (!map || !userLocation || selectedDestination) return;
    const last = lastCenteredRef.current;
    if (
      last &&
      Math.abs(last.latitude - userLocation.latitude) < RECENTER_THRESHOLD_DEGREES &&
      Math.abs(last.longitude - userLocation.longitude) < RECENTER_THRESHOLD_DEGREES
    ) {
      return;
    }
    lastCenteredRef.current = userLocation;
    map.panTo(point(userLocation));
  }, [map, userLocation?.latitude, userLocation?.longitude, destinationId]);

  // The traveller is the live device position when there is one, otherwise the start while
  // planning and driving, or the parking spot once parked. On arrival the destination pin takes over.
  const navigating = status === 'driving' || status === 'walking';
  const traveller =
    status === 'arrived'
      ? null
      : status === 'parked' || status === 'walking'
        ? (liveLocation ?? selectedParking?.location ?? userLocation)
        : status === 'driving'
          ? (liveLocation ?? userLocation)
          : userLocation;
  // biome-ignore lint/correctness/useExhaustiveDependencies: primitive coordinates avoid rebuilding the marker for identical positions
  useEffect(() => {
    if (!map || !libraries || !traveller) return;
    const marker = new libraries.marker.AdvancedMarkerElement({
      map,
      position: point(traveller),
      title: userMode === 'walk' ? 'You' : (sourceName ?? 'Starting location'),
      content: createUserPin(userMode),
      zIndex: 12,
    });
    return () => {
      marker.map = null;
    };
  }, [map, libraries, traveller?.latitude, traveller?.longitude, sourceName, userMode]);

  useEffect(() => {
    if (!map || !libraries || !selectedDestination) return;
    const marker = new libraries.marker.AdvancedMarkerElement({
      map,
      position: point(selectedDestination.location),
      title: selectedDestination.name,
      // Quiet while driving, prominent for the walk and arrival.
      content: createDestinationPin(status === 'driving', status === 'parked' || status === 'walking'),
      zIndex: 15,
    });
    return () => {
      marker.map = null;
    };
  }, [map, libraries, selectedDestination, status]);

  useEffect(() => {
    if (!map || !libraries) return;
    const { CollisionBehavior, AdvancedMarkerElement } = libraries.marker;
    const markers: google.maps.marker.AdvancedMarkerElement[] = [];
    const pins = pinElementsRef.current;
    pins.clear();
    const add = (
      spot: { id: string; name: string | null; location: Coordinate },
      selected: boolean,
    ) => {
      const index = parkingFacilities.findIndex((candidate) => candidate.id === spot.id);
      const distance = index >= 0 ? parkingFacilities[index].destinationDistanceMeters : null;
      const content = createParkingPin({
        rank: index >= 0 ? index + 1 : null,
        distance: distance === null ? null : formatDistance(distance),
        selected,
      });
      pins.set(spot.id, content);
      const marker = new AdvancedMarkerElement({
        map,
        position: point(spot.location),
        title: spot.name ?? 'Parking',
        content,
        // Closer options win when pills overlap; the chosen one always wins.
        zIndex: selected ? 30 : 10 + Math.max(0, parkingFacilities.length - Math.max(index, 0)),
        collisionBehavior: selected
          ? CollisionBehavior.REQUIRED_AND_HIDES_OPTIONAL
          : CollisionBehavior.OPTIONAL_AND_HIDES_LOWER_PRIORITY,
        gmpClickable: true,
      });
      markers.push(marker);
      return marker;
    };
    const activeParking = selectedParking && !['parked', 'walking', 'arrived'].includes(status);
    if (activeParking) add(selectedParking, true);
    for (const spot of parkingFacilities) {
      // Once parked, the chosen spot leaves the map; only its coordinates remain in the store.
      if (spot.id === selectedParking?.id) continue;
      add(spot, spot.id === selectedSpotId).addListener('click', () =>
        onSelectSpotRef.current(spot),
      );
    }
    return () => {
      for (const marker of markers) marker.map = null;
      pins.clear();
    };
  }, [map, libraries, parkingFacilities, selectedSpotId, selectedParking, status]);

  // Emphasise the pin of the card being hovered or focused, without rebuilding markers.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-applies the highlight whenever the pins are rebuilt
  useEffect(() => {
    for (const [id, element] of pinElementsRef.current) {
      element.classList.toggle('is-highlighted', id === highlightedSpotId);
    }
  }, [highlightedSpotId, parkingFacilities, selectedSpotId, selectedParking, status, map]);

  // Follow the traveller while navigating, until the user drags the map away.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new route restarts following
  useEffect(() => {
    if (navigating) {
      setFollowing(true);
      followZoomedRef.current = false;
    }
  }, [navigating, route]);

  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('dragstart', () => setFollowing(false));
    return () => listener.remove();
  }, [map]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: primitive coordinates avoid re-running for identical positions
  useEffect(() => {
    if (!map || !navigating || !following || !liveLocation) return;
    if (!followZoomedRef.current) {
      followZoomedRef.current = true;
      map.setZoom(status === 'walking' ? 18 : 17);
    }
    map.panTo(point(liveLocation));
  }, [map, navigating, following, liveLocation?.latitude, liveLocation?.longitude, status]);

  // Once parked, ease the view toward the destination and the walk ahead.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the status changes to parked
  useEffect(() => {
    if (!map || !libraries || status !== 'parked' || !selectedParking || !selectedDestination) return;
    const bounds = new libraries.core.LatLngBounds();
    bounds.extend(point(selectedParking.location));
    bounds.extend(point(selectedDestination.location));
    map.fitBounds(bounds, {
      top: topInsetRef.current + FRAME_PADDING,
      right: FRAME_PADDING,
      bottom: FRAME_PADDING,
      left: FRAME_PADDING,
    });
  }, [map, libraries, status]);

  // The saved car, on the home screen.
  // biome-ignore lint/correctness/useExhaustiveDependencies: primitive coordinates avoid rebuilding the marker
  useEffect(() => {
    if (!map || !libraries || !carLocation) return;
    const marker = new libraries.marker.AdvancedMarkerElement({
      map,
      position: point(carLocation),
      title: 'Your parked car',
      content: createCarPin(),
      zIndex: 11,
    });
    return () => {
      marker.map = null;
    };
  }, [map, libraries, carLocation?.latitude, carLocation?.longitude]);

  const focusNonce = focusRequest?.nonce;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new nonce is the trigger
  useEffect(() => {
    if (!map || !focusRequest) return;
    map.setZoom(17);
    map.panTo(point(focusRequest.location));
  }, [map, focusNonce]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: draws only when the route or theme changes; the pins to include are read from the store
  useEffect(() => {
    if (!map || !libraries || !route?.geometry.coordinates.length) return;
    const path = route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng }));
    const polyline = new libraries.maps.Polyline({
      map,
      path,
      strokeColor:
        status === 'walking'
          ? cssVariable('--sp-route-walk', '#198754')
          : cssVariable('--sp-route-drive', '#2563eb'),
      strokeWeight: 5,
    });
    // Routes end on the road network, so keep the pins they lead to in view too.
    const { selectedDestination: destination, selectedParking: parking } =
      useNavigationStore.getState();
    const bounds = new libraries.core.LatLngBounds();
    for (const position of path) bounds.extend(position);
    if (parking) bounds.extend(point(parking.location));
    if (destination && status === 'walking') bounds.extend(point(destination.location));
    map.fitBounds(bounds, {
      top: topInsetRef.current + FRAME_PADDING,
      right: FRAME_PADDING,
      bottom: FRAME_PADDING,
      left: FRAME_PADDING,
    });
    const once = libraries.core.event.addListenerOnce(map, 'idle', () => {
      if ((map.getZoom() ?? 0) > MAX_ROUTE_ZOOM) map.setZoom(MAX_ROUTE_ZOOM);
    });
    return () => {
      once.remove();
      polyline.setMap(null);
    };
  }, [map, libraries, route, status, isDark]);

  const zoomBy = (delta: number) => map?.setZoom((map.getZoom() ?? 13) + delta);
  const resumeTarget = navigating ? liveLocation : null;
  const recenter = () => {
    if (!map) return;
    const target = resumeTarget ?? userLocation;
    if (!target) return;
    setFollowing(true);
    map.panTo(point(target));
    if ((map.getZoom() ?? 0) < 15) map.setZoom(16);
  };

  return (
    <div className="sp-map">
      <div ref={hostRef} className="sp-map-canvas" />
      <div className="sp-map-controls">
        <button
          type="button"
          className="sp-map-control"
          aria-pressed={satellite}
          aria-label={satellite ? 'Show the default map' : 'Show satellite view'}
          title={satellite ? 'Default map' : 'Satellite view'}
          onClick={() => setSatellite((value) => !value)}
        >
          <Layers aria-hidden="true" />
        </button>
        <div className="sp-map-control-group">
          <button
            type="button"
            className="sp-map-control"
            aria-label="Zoom in"
            title="Zoom in"
            onClick={() => zoomBy(1)}
          >
            <Plus aria-hidden="true" />
          </button>
          <button
            type="button"
            className="sp-map-control"
            aria-label="Zoom out"
            title="Zoom out"
            onClick={() => zoomBy(-1)}
          >
            <Minus aria-hidden="true" />
          </button>
        </div>
        <button
          type="button"
          className="sp-map-control"
          aria-label={resumeTarget ? 'Re-centre on your position' : 'Centre on the starting point'}
          aria-pressed={resumeTarget ? following : undefined}
          title={
            resumeTarget
              ? following
                ? 'Following your position'
                : 'Re-centre on your position'
              : userLocation
                ? 'Centre on the starting point'
                : 'No starting point yet'
          }
          disabled={!userLocation && !resumeTarget}
          onClick={recenter}
        >
          <LocateFixed aria-hidden="true" />
        </button>
      </div>
      {error && (
        <p role="alert" className="sp-map-error">
          {error}
        </p>
      )}
    </div>
  );
}

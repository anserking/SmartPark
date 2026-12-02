import { useEffect, useRef, useState } from 'react';
import { useTheme } from 'next-themes';

import { createPin } from '@/components/map/pins';
import {
  DEFAULT_MAP_CENTER,
  MAP_ID,
  loadMapLibraries,
  type MapLibraries,
} from '@/lib/googleMaps';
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
  topInset = 0,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [libraries, setLibraries] = useState<MapLibraries | null>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [error, setError] = useState<string | null>(null);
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
  const route = useNavigationStore((state) =>
    state.status === 'walking' ? state.walkingRoute : state.drivingRoute,
  );
  const destinationId = selectedDestination?.id ?? null;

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
    element.setAttribute('aria-label', 'Map of destination and parking');
    hostRef.current.append(element);
    const instance = new libraries.maps.Map(element, {
      center: viewRef.current.center,
      zoom: viewRef.current.zoom,
      mapId: MAP_ID,
      colorScheme: isDark
        ? libraries.core.ColorScheme.DARK
        : libraries.core.ColorScheme.LIGHT,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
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

  // biome-ignore lint/correctness/useExhaustiveDependencies: primitive coordinates avoid rebuilding the marker for identical positions
  useEffect(() => {
    if (!map || !libraries || !userLocation) return;
    const marker = new libraries.marker.AdvancedMarkerElement({
      map,
      position: point(userLocation),
      title: sourceName ?? 'Starting location',
      content: createPin({ kind: 'user' }),
      zIndex: 12,
    });
    return () => {
      marker.map = null;
    };
  }, [map, libraries, userLocation?.latitude, userLocation?.longitude, sourceName]);

  useEffect(() => {
    if (!map || !libraries || !selectedDestination) return;
    const marker = new libraries.marker.AdvancedMarkerElement({
      map,
      position: point(selectedDestination.location),
      title: selectedDestination.name,
      // Quiet while driving, prominent for the walk and arrival.
      content: createPin({ kind: 'destination', label: 'D', muted: status === 'driving' }),
      zIndex: 15,
    });
    return () => {
      marker.map = null;
    };
  }, [map, libraries, selectedDestination, status]);

  useEffect(() => {
    if (!map || !libraries) return;
    const markers: google.maps.marker.AdvancedMarkerElement[] = [];
    const add = (spot: { id: string; name: string | null; location: Coordinate }, selected: boolean) => {
      const marker = new libraries.marker.AdvancedMarkerElement({
        map,
        position: point(spot.location),
        title: spot.name ?? 'Parking',
        content: createPin({ kind: 'parking', label: 'P', selected }),
        zIndex: selected ? 20 : 5,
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
    };
  }, [map, libraries, parkingFacilities, selectedSpotId, selectedParking, status]);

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

  return (
    <div className="sp-map">
      <div ref={hostRef} className="sp-map-canvas" />
      {error && (
        <p role="alert" className="sp-map-error">
          {error}
        </p>
      )}
    </div>
  );
}

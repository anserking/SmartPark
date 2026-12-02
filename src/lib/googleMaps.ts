/**
 * Loads the Google Maps JavaScript API once and exposes its libraries.
 *
 * Advanced markers need a Map ID. Set VITE_GOOGLE_MAP_ID to a Map ID created in
 * Google Cloud; without one Google's DEMO_MAP_ID is used, which is meant for
 * development only.
 */
export const DEFAULT_MAP_CENTER = { lat: 24.8546842, lng: 67.0207055 };
export const MAP_ID: string = import.meta.env.VITE_GOOGLE_MAP_ID || 'DEMO_MAP_ID';

export type MapLibraries = {
  core: google.maps.CoreLibrary;
  maps: google.maps.MapsLibrary;
  marker: google.maps.MarkerLibrary;
};

const READY_CALLBACK = '__smartParkMapsReady';

let scriptPromise: Promise<void> | null = null;
let librariesPromise: Promise<MapLibraries> | null = null;

function loadScript(): Promise<void> {
  if (typeof google !== 'undefined' && typeof google.maps?.importLibrary === 'function') {
    return Promise.resolve();
  }
  if (scriptPromise) return scriptPromise;
  const key = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  if (!key) return Promise.reject(new Error('Google Maps browser key is missing.'));
  scriptPromise = new Promise<void>((resolve, reject) => {
    // With loading=async the library functions appear only once Google calls back,
    // not when the <script> element fires `load`.
    Reflect.set(window, READY_CALLBACK, () => {
      Reflect.deleteProperty(window, READY_CALLBACK);
      if (typeof google !== 'undefined' && typeof google.maps?.importLibrary === 'function') resolve();
      else reject(new Error('Google Maps did not initialize.'));
    });
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async&callback=${READY_CALLBACK}`;
    script.async = true;
    script.onerror = () => reject(new Error('Google Maps could not load.'));
    document.head.append(script);
  }).catch((error: unknown) => {
    scriptPromise = null;
    throw error;
  });
  return scriptPromise;
}

export function loadMapLibraries(): Promise<MapLibraries> {
  if (!librariesPromise) {
    librariesPromise = loadScript()
      .then(async () => {
        const [core, maps, marker] = await Promise.all([
          google.maps.importLibrary('core'),
          google.maps.importLibrary('maps'),
          google.maps.importLibrary('marker'),
        ]);
        return { core, maps, marker };
      })
      .catch((error: unknown) => {
        librariesPromise = null;
        throw error;
      });
  }
  return librariesPromise;
}

/** Resolves the `google.maps` namespace once the maps and marker libraries are ready. */
export async function loadMaps(): Promise<typeof google.maps> {
  await loadMapLibraries();
  return google.maps;
}

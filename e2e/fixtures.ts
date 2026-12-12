import { expect, test as base, type Page } from '@playwright/test';

/** Where the traveller starts, and the parking spot and destination used by the stubbed API. */
export const START = { latitude: 24.8138, longitude: 67.0257 };
export const PARKING = { latitude: 24.8025, longitude: 67.0295 };
export const DESTINATION = { latitude: 24.8021, longitude: 67.03 };

// A stand-in for the Google Maps script: just enough of the API for the app to draw pins into the DOM.
const FAKE_MAPS = `
(() => {
  const noop = () => ({ remove() {} });
  class FakeMap {
    constructor(element, options) {
      this.zoom = options.zoom; this.center = options.center;
      this.layer = document.createElement('div'); this.layer.className = 'gm-style';
      element.append(this.layer);
    }
    setOptions() {} addListener() { return noop(); } getCenter() { return { toJSON: () => this.center }; }
    getZoom() { return this.zoom; } setZoom(z) { this.zoom = z; } panTo(c) { this.center = c; }
    setCenter(c) { this.center = c; } panBy() {} fitBounds() {} setMapTypeId() {}
  }
  class Marker {
    constructor(options) {
      this.content = options.content; this._map = null; this.map = options.map;
    }
    set map(value) {
      if (this._map) this.content.remove();
      this._map = value;
      if (value) value.layer.append(this.content);
    }
    get map() { return this._map; }
    addListener(type, handler) { this.content.addEventListener(type, handler); }
  }
  const libraries = {
    core: {
      ColorScheme: { DARK: 'DARK', LIGHT: 'LIGHT' },
      LatLngBounds: class { extend() {} },
      event: { addListenerOnce: noop },
    },
    maps: { Map: FakeMap, Polyline: class { setMap() {} } },
    marker: {
      AdvancedMarkerElement: Marker,
      CollisionBehavior: { REQUIRED_AND_HIDES_OPTIONAL: 'a', OPTIONAL_AND_HIDES_LOWER_PRIORITY: 'b' },
    },
  };
  window.google = { maps: { importLibrary: async (name) => libraries[name] } };
  const callback = new URL(document.currentScript.src).searchParams.get('callback');
  if (callback && window[callback]) window[callback]();
})();
`;

const json = (body: unknown) => ({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify(body),
});

const dolmen = {
  id: 'dest-dolmen',
  name: 'Dolmen Mall - Clifton',
  category: 'shopping_mall',
  address: 'Dolmen City, Clifton, Karachi',
  location: DESTINATION,
  placeId: 'ChIJdolmenPlace1',
};

function spot(id: string, name: string, distance: number, extra: Record<string, unknown> = {}) {
  return {
    id,
    name,
    address: 'Block 4, Clifton, Karachi',
    location: PARKING,
    parkingType: 'parking',
    fee: null,
    hourlyFee: null,
    capacity: null,
    supportsCar: null,
    supportsBike: null,
    destinationDistanceMeters: distance,
    destinationDistanceMethod: 'straight_line',
    userDistanceMeters: 1300,
    userDriveSeconds: 420,
    userDriveMeters: 3500,
    availabilityStatus: 'unknown',
    verificationStatus: 'unverified',
    source: 'google_maps',
    rating: null,
    ratingCount: null,
    openingHours: null,
    photos: [],
    ...extra,
  };
}

const recommendations = [
  spot('google/open', 'Dolmen Executive Tower Parking', 64, {
    rating: 4.3,
    ratingCount: 13,
    openingHours: { openNow: true, weekdayDescriptions: Array(7).fill('Today: Open 24 hours') },
  }),
  spot('google/second', 'Harbour Front Valet Parking', 111, { rating: 4.5, ratingCount: 22 }),
  spot('google/closed', 'PMI Parking', 187, {
    openingHours: { openNow: false, weekdayDescriptions: [] },
  }),
];

const step = (instruction: string, maneuver: string | null, distance: number, from: number, to: number) => ({
  instruction,
  detail: null,
  maneuver,
  distanceMeters: distance,
  durationSeconds: distance / 10,
  start: { latitude: from, longitude: 67.0257 },
  end: { latitude: to, longitude: 67.0295 },
});

const driveRoute = {
  geometry: {
    type: 'LineString',
    coordinates: [
      [START.longitude, START.latitude],
      [67.0275, 24.808],
      [PARKING.longitude, PARKING.latitude],
    ],
  },
  distanceMeters: 1500,
  durationSeconds: 300,
  trafficAware: true,
  steps: [
    step('Head northwest toward Parkside Ave', 'DEPART', 400, 24.8138, 24.81),
    step('Turn left onto Sea View Rd', 'TURN_LEFT', 700, 24.81, 24.806),
    step('Turn right, then arrive at parking', 'TURN_RIGHT', 400, 24.806, 24.8025),
  ],
};

const walkRoute = {
  geometry: {
    type: 'LineString',
    coordinates: [
      [PARKING.longitude, PARKING.latitude],
      [DESTINATION.longitude, DESTINATION.latitude],
    ],
  },
  distanceMeters: 60,
  durationSeconds: 70,
  trafficAware: false,
  steps: [step('Head east toward the entrance', 'DEPART', 60, 24.8025, 24.8021)],
};

async function stubNetwork(page: Page) {
  await page.route(/maps\.googleapis\.com\/maps\/api\/js/, (route) =>
    route.fulfill({ contentType: 'text/javascript', body: FAKE_MAPS }),
  );
  await page.route('**/api/destinations/search**', (route) => route.fulfill(json({ results: [dolmen] })));
  await page.route('**/api/destinations/place/**', (route) => route.fulfill(json(dolmen)));
  await page.route('**/api/parking/recommendations**', (route) =>
    route.fulfill(json({ results: recommendations, distanceMethod: 'straight_line' })),
  );
  // Playwright tries the most recently added route first, so the specific one goes last.
  await page.route('**/api/routes/*', (route) => route.fulfill(json(driveRoute)));
  await page.route('**/api/routes/walk', (route) => route.fulfill(json(walkRoute)));
}

export const test = base.extend<{ app: Page }>({
  app: async ({ page, context }, use) => {
    await context.setGeolocation(START);
    await stubNetwork(page);
    await page.goto('/dashboard');
    await use(page);
  },
});

export { expect };

/** Search through the category chip, pick Dolmen Mall, and wait for the parking list. */
export async function chooseDestination(page: Page) {
  await page.getByRole('button', { name: 'Malls' }).click();
  await page.getByRole('option', { name: /Dolmen Mall/ }).click();
  await expect(page.getByRole('button', { name: /Dolmen Executive Tower Parking/ })).toBeVisible();
}

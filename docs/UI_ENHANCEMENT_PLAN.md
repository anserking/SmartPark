# SmartPark UI/UX enhancement plan

Goal: make the SmartPark journey feel like Google Maps (floating search, draggable bottom sheet,
clean markers, glanceable navigation) without touching the working search → recommend → drive →
park → walk → arrive logic.

Basis: code review of `DashboardPage.tsx`, `GoogleSmartParkMap.tsx`, `dashboard.css`, the search
components, the Zustand store and the backend routes, plus a live run of the app (mobile viewport,
Dolmen Mall – Clifton search) on 2026-12-02. Baseline: 10 frontend tests pass, `tsc --noEmit` is clean.

## 1. What exists today

| Layer | State |
| --- | --- |
| Journey logic | Zustand state machine (`idle → destination_selected → driving → parked → walking → arrived`), guarded transitions, tested. Solid. Keep as is. |
| Map | Raw Google Maps JS loader, legacy `google.maps.Marker`, SVG data-URL pins, one polyline, `fitBounds` on route. |
| Search | Two near-identical autocomplete components (source, destination) hitting `/api/destinations/search` (Google Places New). |
| Results | Top-5 list with name, address, straight-line distance to destination, "Verified / not confirmed". |
| Layout | Desktop: 410 px left panel + map. Mobile: top planner card + bottom sheet (tap-to-expand only). |
| Backend | FastAPI: Places search, recommendations, Routes (polyline, distance, duration only), admin CRUD. Backend is not part of this UI work except small additions in phase 3. |

## 2. What is lacking (found in code and in the live run)

### Bugs and regressions
1. **Dark-mode leak.** `ThemeProvider defaultTheme="system"` adds `.dark`; `ui/input.tsx` has
   `dark:bg-input/30`, which beats `.sp-route-fields input`. On a dark OS theme the search fields
   render as grey, disabled-looking boxes on a white card (confirmed in the live run; computed
   background `rgba(39,39,42,0.3)`).
2. **Destination muting was lost in the Google migration.** TODO #10 / the brief require the
   destination to be muted while driving and prominent while walking. `GoogleSmartParkMap.tsx`
   always draws the same orange `D` pin. Also no car/bike → walking-person icon swap; the user
   marker is always an `S` pin.
3. **Typing in the destination box during a trip wipes the trip.** `DestinationSearch.handleChange`
   calls `clearDestination()` and the input is never disabled once driving/walking has started.
4. **Route is framed behind the UI.** `fitBounds(bounds)` has no padding, so on mobile the route
   sits under the planner card and the bottom sheet. Selection also uses `setCenter/setZoom`
   (instant jump) instead of an animated pan.
5. **Google logo / attribution is covered** by the bottom sheet on mobile (compliance risk, not
   only cosmetic).
6. **`userDistanceMeters` is returned by the API and validated, but never shown.** The brief asks to
   distinguish "distance from destination" from "driving distance from you". `hourlyFee` is also
   never shown.

### UX gaps versus Google Maps
- Planner card keeps taking roughly 40 % of a phone screen after a destination is chosen; Google
  collapses it to a one-line route header.
- Bottom sheet has two heights and no drag; only one result is visible by default.
- All parking pins look identical, overlap in dense areas (see Dolmen cluster), and carry no label.
  `google.maps.Marker` is deprecated in favour of `AdvancedMarkerElement`.
- No recenter button, no follow-me mode, no live "next turn" banner, no step list, no arrival time.
- No recents, saved places, category chips (mall, hospital, university…), swap button, or clear (×).
- Parking cards repeat "Availability not confirmed" five times (noise); no sort or filter, no
  "best match" cue, no walking time from the parking spot to the destination.
- Arrival is a dead end: no trip summary, no "where did I park" memory.
- Body text is 10–12 px in most of the panel; Google uses 14 px+ for primary text.

### Code health
- `DashboardPage.tsx` (372 lines) mixes data fetching, routing, layout and JSX.
- `dashboard.css` styles child components through brittle selectors
  (`.sp-source-search > div:last-of-type button`), and colours are hard-coded instead of tokens.
- Two search components duplicate ~100 lines.
- Orphaned Firebase-era pages (`/parking-spots`, `/sessions`, `/profile`, `/rewards`,
  `/notifications`, `/settings`, login/register) are routed but unlinked; `ParkingSpotsPage.tsx` has
  `// @ts-nocheck`. Admin is linked in the public nav.
- No component or end-to-end test of the journey UI (tests cover services and the store only).

## Progress

**Phase 0: done (2026-12-02), not committed.**
- Theme: `src/styles/tokens.css` holds every colour as a light/dark pair; header switch cycles System → Light → Dark.
  The dashboard no longer uses shadcn `Input`/`Button`, which removed the `dark:bg-input/30` clash.
- Search: one shared `PlaceAutocomplete` replaces the two duplicated components; both fields lock once driving starts;
  cancelling a trip empties the destination field.
- Map: `AdvancedMarkerElement` with theme-aware DOM pins, loader in `src/lib/googleMaps.ts`, Google dark map follows the theme.
  Camera moves on destination change only (GPS ticks no longer reset zoom), framing uses top padding so pins are not hidden
  behind the planner, walking frames include the destination pin, parked spot leaves the map, destination is muted while driving.
- Phone layout: the map ends where the sheet begins, so the Google logo is never covered.
- `DashboardPage` went from 372 to about 230 lines; `TripPlanner`, `ParkingResults`, `ParkingActions`, `JourneyGuidance`
  and `useTripRoutes` are separate files.
- Legacy: `/parking-spots`, `/sessions`, `/profile`, `/rewards`, `/notifications`, `/settings` are unrouted (files still exist,
  including `ParkingSpotsPage.tsx` with `@ts-nocheck`); delete them when you confirm. Admin link removed from the header; `/admin` still works by URL.
- Open item: the map uses Google's `DEMO_MAP_ID` until you create a Map ID and set `VITE_GOOGLE_MAP_ID`.
- Checks: `tsc` clean, 10 tests pass, production build passes, Biome diagnostics 37 (was 46 at last commit), journey run end to end
  at 375 px in light and dark, desktop layout measured at 1280 px.

**Phase 1: done (2026-12-02), not committed.**
- Phone shell: no header; a floating search pill (brand mark, destination search, theme switch) with chips for
  "From: …" and place types (Malls, Hospitals, Universities, Markets, Restaurants). After choosing a destination the
  top becomes a compact route card (cancel, From/To, edit). The edit button opens a full-screen route editor with
  swap, "Use my location" and "Choose on map".
- Bottom sheet: peek / half / full heights, draggable with flick-to-step and a keyboard alternative (Arrow keys on the
  handle). The action footer (vehicle toggle and Start driving) stays visible at every height. The map shrinks only
  between peek and half, so the Google logo is never covered. Snap logic has unit tests.
- Desktop: the side panel is collapsible ("Hide the side panel" / "Show panel") and compacts once a destination is chosen.
- Map chrome: satellite toggle, zoom in/out, centre on the starting point.
- Markers: parking options are label pills (list rank + distance to the destination) that stay in step with the list
  (hover or focus a card to emphasise its pin). The traveller marker is a dot at the start, a car or bike while driving,
  and a walker at the parking spot while walking.
- Moved to Phase 2 as planned: recents and saved places.
- Known trade-off: overlapping parking pills hide the lower-ranked ones until you zoom in; the list always shows all five.
- Checks: `tsc` clean, 14 tests pass, production build passes, Biome 38 findings (46 at the last Phase 0 baseline).
  Phone journey run end to end in light and dark in the preview, including drag to full and peek, a pin tap and the walk.
  Drags were exercised with emulated mouse input, not a real touchscreen.

**Phase 2: done (2026-12-02), not committed.**
- Backend: parking lookups now request rating, rating count, opening hours and photo references (destination search
  does not, to keep its cost down). Closed places are ranked below open or unknown ones. New: `placeId` on destination
  results, `GET /api/destinations/place/{id}`, and `GET /api/places/photo` (key stays on the server, input validated,
  private one-hour browser cache, nothing stored). 8 new backend tests (60 total).
- Cards: rank, name, address, rating and review count, Open now / Closed now, rough walk time (about 80 m a minute
  plus a 25% detour allowance, labelled with ≈), straight-line distance from you, fee when known, "Bikes only",
  "Verified", one photo thumbnail with its author credit, and a single "Best match" badge with its reason.
  The selected card expands to today's hours and a photo strip with linked credits.
- Sort and filter: Closest, Top rated and Cheapest appear only when the data supports them; "Open now" appears only
  when at least one place has hours. List and map pins share one order, so pin numbers match the cards.
- States: shimmer skeletons, an error with "Try again", an empty state with "Search a wider area" (2 km to 5 km), and
  a "Show all" path when the Open now filter hides everything. The "availability not confirmed" line appears once,
  not on every card.
- Saved places: Home and Work from a bookmark in the sheet heading; recent destinations (five) are kept
  automatically. Only Google place IDs are stored, in this browser; names are looked up again, and only while the
  search field is focused. Focusing the empty search field lists them.
- Verified live: ratings and open-now data on real Karachi results, sorting, filtering, best match, save/recall of
  Home, error/retry/empty/widen, and skeletons, on a phone-size viewport in light and dark and a desktop viewport.
  Not verified live: photos. Google returned no photo references for any Karachi parking place or for Dolmen Mall
  itself (also via place details), so the photo layout was checked with mocked data and the proxy with unit tests.
- Not done: drive time from you. The API still has only straight-line distance from you, and a real drive time needs
  a Routes call per option (extra cost), so it is left for Phase 3 with the route steps.
- Checks: `tsc` clean, 32 frontend and 60 backend tests pass, production build passes, Biome 41 findings.

**Phase 3: done (2026-12-02), not committed.**
- Backend: route responses now carry turn-by-turn `steps` (instruction, extra line, maneuver, distance, start/end) with
  invisible direction marks removed, and `trafficAware` (car and bike routes request traffic-aware ETAs; walking
  cannot). New `drive_times` helper makes one batched Routes matrix call so each parking option can show a real drive
  time from the user; if it fails the straight-line distance is shown instead. 5 new backend tests (65 total).
- Journey UI: a Plan, Drive, Park, Walk, Arrive stepper; a next-instruction banner (arrow, distance, text) above the
  map on phones and in the panel on desktop; arrival clock time, time left and distance to go; "Time includes current
  traffic"; a collapsible list of all steps with the current one marked; an off-route warning.
- Live guidance follows the real device position only. If the start was pinned or chosen, progress describes the
  planned route from its start (the panel says so). Progress is forward-only and measured along the route, projected
  onto its line segments, so loops and fast position jumps do not confuse the banner. The route maths is unit-tested.
- Follow camera: while navigating the map follows the live position and stops when the user drags; the locate button
  becomes "re-centre". The traveller shows as a dot, a car or bike while driving, and a walker on foot, at the live
  position (or the parking spot when no live position exists). The destination pops when the walk begins.
- Near-parking prompt: within 60 m of the chosen spot the panel asks "Have you parked?" with Yes or Not yet.
  It never assumes; confirmation stays manual.
- Arrival: summary of drive, walk, planned total and actual trip time; "Save my parked car" (optional note) is offered
  once parked and on arrival. The home screen then shows "Your parked car" with Show on map, Walk to it and Clear,
  plus a car pin. Only the spot's coordinates, the note and the time are stored, in this browser, for 48 hours.
- Open in Google Maps buttons for the drive and walk legs (coordinates only; the device location is used as the origin
  when live).
- Verified live in the preview with a simulated device location: real route steps and traffic ETA, banner and ETA
  updating along the real route, step advance, the near-parking prompt and dismissal, park, save-car with a note,
  walking banner and ETA, arrival summary, home car card, on a phone-size light viewport; guidance panel on a
  desktop dark viewport. Real GPS on a moving device was not tested.
- Not verified live: drive times on the cards. Google refused the Routes matrix request for this API key
  (403 PERMISSION_DENIED), so cards fall back to straight-line "from you" distance. Enabling the Routes API
  matrix method for the key should make them appear; the batching and fallback are covered by tests.
- Not done: the parking pin does not shrink away (it simply leaves the map), and there is no re-routing.
- Checks: `tsc` clean, 50 frontend and 65 backend tests pass, production build passes, Biome 41 findings.

## 3. Implementation plan

Each phase leaves the app working and ends with: `npm test`, `npx tsc --noEmit`, a mobile + desktop
visual check, and a commit. Estimates assume one developer.

### Phase 0: Fix and prepare (about 2 days)
- **Theme foundation (light and dark both supported).** Define every `.sp-*` colour as a light/dark
  CSS variable pair in `tokens.css`, keyed off the existing `.dark` class from `next-themes`. Delete the
  `dark:bg-input/30` clash by styling the search inputs from those tokens. Add a Light / Dark / System
  switch (small button in the header, default System, choice remembered).
- Lock `DestinationSearch` and `SourceLocationSearch` once the status is not `idle` / `destination_selected`.
- Add padding-aware framing (`fitBounds(bounds, {top, bottom, left, right})`) and `panTo` / animated zoom.
- Move attribution clear of the sheet (bottom offset equal to the sheet's peek height, or a `Map` padding).
- Create a Cloud map ID, switch to `AdvancedMarkerElement`, and load the library with `importLibrary`.
- Extract from `DashboardPage`: `PlannerPanel`, `ParkingResults`, `JourneyPanel`, and a `useTripRoutes`
  hook. Replace the hard-coded colours with CSS variables in one `tokens.css`.
- Decide on the legacy pages: delete, or move to `src/legacy/` and unroute them. Hide Admin from the public nav.

### Phase 1: Google-Maps-style shell (about 2–3 days)
- **Mobile:** floating search pill at the top (single field; "Choose starting point" opens a full-screen
  route editor with swap button, recents, "Your location", "Choose on map"). Category chips under the pill.
- **Bottom sheet:** three snap points (peek ≈ 120 px, half, full), pointer-drag with velocity snap,
  `prefers-reduced-motion` respected, map padding follows the sheet height.
- **Desktop:** keep the left panel, but collapsible, with the same route editor and results component.
- **Map chrome:** custom recenter button, compact zoom control, layer toggle (default / satellite) bottom-right.
- **Dark map:** pass the Map ID's `colorScheme` (light/dark) from the active theme so the Google map and the
  panels switch together. Marker and route colours get dark-theme variants with checked contrast.
- **Markers:** destination (red, becomes grey while driving), user (blue dot with accuracy ring; car/bike
  glyph while driving, walker glyph while walking), parking as rounded pills showing distance
  (`64 m`), selected pill enlarged and dark green. Collision-avoid by letting `AdvancedMarker`
  `collisionBehavior` hide overlaps, and list ↔ marker hover/focus sync.

### Phase 2: Parking results that decide for you (about 3 days)
- Card content: name, one-line address, **walk time + distance to destination**, **drive time/distance
  from you** (use the already-returned `userDistanceMeters`), fee when known, vehicle compatibility, a
  single "Best match" badge on the top result with the reason ("closest to entrance").
- **Google ratings, opening hours and photos (decided: included).**
  - Backend: add `places.rating`, `places.userRatingCount`, `places.currentOpeningHours`,
    `places.photos` to the nearby-search field mask and to the recommendation schema/Zod schema. These
    fields move the request to a higher-priced Places tier, so set a quota and a budget alert first.
  - UI: star rating with count, "Open now / Closes 22:00 / Closed" pill (shown only when Google returns
    hours; never guessed), one photo thumbnail per card, full gallery strip in the expanded sheet.
  - Photos are fetched through a small backend endpoint that streams the Places photo media, so the
    server key is not exposed, and nothing is stored. Show the required author attribution next to each
    photo and keep the Google attribution visible.
  - Closed places are de-ranked and labelled, not hidden. Ratings and hours are shown as Google's data,
    not as SmartPark-verified availability.
  - Add an "Open now" filter chip.
- Sort/filter chips: Closest, Cheapest (only when fees exist), Car / Bike.
- Show the "availability not confirmed" disclaimer once at the sheet header, not per card; highlight
  only exceptions (Verified, Unavailable).
- Skeleton loaders, retry button on errors, empty state that suggests widening the radius.
- Recents and saved places (Home / Work). Store **place IDs only** and re-fetch names so Google's
  caching rules are respected (see risks).

### Phase 3: Journey experience (about 3–4 days)
- Journey stepper at the top of the guidance panel: Plan → Drive → Park → Walk → Arrive.
- Driving HUD: top banner with next instruction and distance, bottom bar with ETA (clock time),
  remaining distance, "I've parked" button; follow-me camera that stops when the user pans, with a
  "Re-center" chip.
- Near-parking prompt ("You're close to Dolmen Executive Tower Parking. Have you parked?") using
  geolocation radius **as a prompt only**, per the brief; manual confirmation stays.
- Transition animation drive → walk: parking pin shrinks away, destination pin grows to prominent,
  camera eases to the walking route.
- Arrival card: total time, walking distance, parking name, **Save my parked car** (location + note +
  timestamp, local storage) and **Find my car** entry on the home screen.
- "Open in Google Maps" deep link for the drive and walk legs (hands-off turn-by-turn without building
  a full navigator).
- Backend (small): extend the Routes field mask with `legs.steps.navigationInstruction`,
  `legs.steps.distanceMeters`, `routes.travelAdvisory`; add `routingPreference: TRAFFIC_AWARE` for car.
  Update `RouteResult` schema and tests.

### Phase 4: Quality and release (about 2 days)
- Playwright journey test with mocked `/api` and a stubbed Maps loader: search → pick parking → drive →
  parked → walk → arrived; run at 375 px and 1280 px.
- Accessibility pass: focus order through sheet states, `aria-live` for instructions, min 44 px targets,
  contrast check, base text 14 px, keyboard drag alternative for the sheet.
- Contrast and screenshot checks in both themes; Playwright runs the journey in light and dark.
- PWA: install prompt, offline banner. Then close TODO #18 (Netlify + Render deploy).

## 4. Feature ideas, ranked by value for effort

| # | Feature | Why it matters | Cost |
| --- | --- | --- | --- |
| 1 | Save parked car / Find my car | The real "last mile" pain; completes the loop after arrival | Low |
| 2 | Drive-vs-park comparison ("park here: 6 min drive + 3 min walk") | Explains SmartPark's value in one line | Low–med |
| 3 | Recents, saved places, category chips | Cuts typing to one tap | Low |
| 4 | Step list, next-turn banner, clock-time ETA | Closes the biggest "feels like Google Maps" gap | Med |
| 5 | Open in Google Maps hand-off | Reliable navigation without owning a navigator | Low |
| 6 | Near-parking prompt | Natural drive→walk trigger | Low |
| 7 | Traffic-aware ETA, route alternatives | Better decisions on Karachi roads | Med |
| 8 | Community availability reports ("Full", "Gate closed", fee seen) | The only honest source of availability; feeds the existing admin verification flow | Med–high |
| 9 | Opening hours, rating, photos (**committed, Phase 2**) | Richer cards; **billing impact** (see risks) | Low code, ongoing cost |
| 10 | Urdu / English with RTL | Real audience in Karachi | Med |
| 11 | Voice prompts (`speechSynthesis`) | Hands-free driving | Low |
| 12 | Accessible-parking / EV / covered / guarded filters | Needs data source; start with admin-entered tags | Med |
| 13 | Trip history and stats | Uses the existing `navigation_sessions` table | Med |

Out of scope on purpose: payments, reservations, fake live availability, fake traffic.

## 5. Risks and decisions needed

- **Google data rules.** Names and addresses must not be stored persistently (already a TODO #16
  constraint). Recents/saved places should keep only place IDs and re-fetch. Photos, ratings and hours
  need attribution and use higher-priced Places field tiers; check pricing and set quotas before enabling.
- **API key exposure.** The browser key is public; restrict it by HTTP referrer and by API in Google Cloud
  before deploying.
- **Photos and ratings** raise Places cost per request. Cap the result count at five, request the extra
  fields only for the recommendation call, and add a budget alert. Photo URLs are never persisted.
- **Marker migration** requires a map ID; cloud-based map styling is configured in the Google Cloud console.
- **Two-wheeler routing** is not guaranteed in Pakistan; the current bike mode uses driving routes. Keep
  the limitation visible or verify coverage before promising it.
- **Scope creep.** Phases 0–2 deliver the visible "Google Maps feel"; 3 delivers the product value.
  Ship after each phase.

## 6. Decisions (2026-12-02)

| Question | Decision |
| --- | --- |
| Theme | Light and dark both supported, System by default, user switch. Built from Phase 0. |
| Ratings, hours, photos | Yes. Phase 2, with quota and budget alert before enabling. |
| Driving leg | In-app step list and next-turn banner, plus an Open in Google Maps hand-off. No re-routing or off-route detection. |
| Extras (Urdu/RTL, community reports, voice, trip history) | No preference given. Kept as an unscheduled backlog (table rows 8, 10, 11, 13). Not in any phase. |

Effect on the estimate: Phase 0 grows by about a day (theme tokens and switch), Phase 2 by about a
day (Places fields, photo endpoint, attribution), Phase 4 shrinks slightly. Total is about 12–14 days.

## 7. Suggested order

Phase 0 → Phase 1 → Phase 2 → Phase 3 (stepper, arrival + Find my car, near-parking prompt first) →
Phase 4. If time is short, Phases 0–2 plus "Save parked car" give the biggest visible improvement.

# SmartPark — Full MVP Implementation Brief

## 1. Project Context

We are building **SmartPark**, a parking discovery and navigation application specifically designed for Karachi, Pakistan.

This is a university semester project for:

- Department: Computer Science
- Course: CSL221 — Data Structures & Algorithm Lab
- Semester: 03
- Project members: Syed Muhammad Anser and Muhammed Hammad

The objective is to produce a fully functional, polished, publicly demonstrable MVP.

This is NOT intended to be a generic parking management system, parking reservation platform, or static map demonstration.

SmartPark solves a specific problem: navigation applications take drivers to the destination building, but they do not necessarily guide them to an appropriate nearby parking facility.

SmartPark should connect the actual destination with nearby parking facilities and provide a continuous driving-to-walking navigation experience.

## 2. Existing Repository

We are starting from this fork:

https://github.com/Johnkelvin-J/parking

The repository reportedly uses:

- React
- TypeScript
- Vite
- Tailwind CSS
- Leaflet
- Firebase

IMPORTANT:

Before making any changes:

1. Inspect the complete existing repository.
2. Read its README and package configuration.
3. Inspect the existing application architecture.
4. Identify reusable components, map functionality, search functionality and existing workflows.
5. Inspect its Firebase integration and identify what needs replacing.
6. Inspect its LICENSE and third-party dependencies.
7. Identify broken functionality and existing technical debt.

Do not blindly rewrite the application.

Reuse components and functionality where they are useful. Refactor where necessary.

Our target architecture is React + TypeScript + MapLibre + FastAPI + PostgreSQL/PostGIS.

If the existing Leaflet implementation is genuinely useful, assess whether migrating to MapLibre provides enough benefit before undertaking a complete migration.

Do not waste time rewriting working functionality merely to use a different library.

## 3. Product Vision

SmartPark should provide this complete user journey:

1. The user opens SmartPark.
2. The user searches for a destination in Karachi.
3. SmartPark resolves the destination to actual geographic coordinates.
4. SmartPark discovers nearby parking facilities.
5. The map displays the destination and surrounding parking locations.
6. The destination marker remains visible in a muted/light shade.
7. The user selects a parking facility.
8. SmartPark calculates and displays a driving route from the user's current location to that parking facility.
9. The user reaches the parking location.
10. The user confirms that they have parked.
11. The selected parking marker disappears from the active navigation view.
12. The destination marker becomes prominent.
13. The user's navigation mode switches from a car/bike to a walking person.
14. SmartPark calculates the pedestrian route from the parking location to the actual destination.
15. The user receives walking distance and estimated walking time.
16. The user can confirm arrival and complete the journey.

This driving-to-walking transition is a core product feature, not an optional enhancement.

## 4. Technology Stack

### Frontend

- React
- TypeScript
- Vite
- Tailwind CSS
- MapLibre GL JS
- Zustand for application state
- Lucide React for icons
- Axios or Fetch API for backend communication

### Backend

- Python 3.11+
- FastAPI
- Uvicorn
- Pydantic
- SQLAlchemy 2
- GeoAlchemy2
- Psycopg

### Database

- PostgreSQL
- PostGIS

### Geographic data

- OpenStreetMap
- Overpass API for nearby parking discovery
- Nominatim or Photon for destination geocoding
- OSMnx for road-network extraction and preparation

### Routing

- OpenRouteService for driving and walking directions during the MVP.
- Our own Dijkstra implementation for the academic DSA requirement and parking ranking.

### Deployment

- Vercel for frontend
- Render for backend
- Neon PostgreSQL with PostGIS support, subject to extension availability

Avoid adding unnecessary technologies.

Do not introduce Redis, microservices, Kubernetes, complex authentication or payment processing into the MVP.

## 5. Core Application Features

### A. Interactive Map

Build a map-first application.

The map must:

- Open centered on Karachi.
- Support zooming and panning.
- Display the user's current location when permission is granted.
- Display the searched destination.
- Display discovered parking facilities.
- Display selected parking.
- Display driving and walking routes.
- Support custom marker icons.
- Support responsive mobile and desktop layouts.

Use separate map layers or GeoJSON sources for:

- User location
- Destination
- Parking facilities
- Selected parking
- Driving route
- Walking route

The destination should remain visible during driving navigation, but in a muted visual style.

### B. Destination Search

Users should be able to search for actual places in Karachi.

Examples:

- Bahria University Karachi
- Empress Market
- Dolmen Mall Clifton
- Jinnah Postgraduate Medical Centre
- Saddar

Implement:

- Search input with debounce.
- Autocomplete.
- Search result selection.
- Destination details.
- Geographic coordinate resolution.

Do not use a static list as the only search implementation.

Use a geocoding provider and cache useful results.

### C. Parking Discovery

Use OpenStreetMap as the initial geographic source for discovering parking.

Query Overpass API for relevant tags, including:

- amenity=parking
- amenity=motorcycle_parking
- amenity=parking_entrance
- amenity=parking_space

Support parking facilities represented as nodes, ways and relations.

Handle area geometries correctly. Do not assume every parking facility is represented by a single coordinate.

Extract:

- OSM ID
- Name
- Coordinates or geometry
- Parking type
- Fee information where available
- Capacity where available
- Access information where available
- Vehicle-related information where available

Normalize the results before displaying them.

Deduplicate facilities using their OSM identifiers.

IMPORTANT:

OpenStreetMap data is incomplete and may not reflect actual operational status.

Never assume a parking facility is open, available, safe or suitable merely because it appears in OSM.

Use explicit availability states:

- Verified
- Unverified
- Unavailable
- Unknown

Do not invent live parking availability.

### D. Parking Recommendations

When a destination is selected:

1. Retrieve its coordinates.
2. Search for parking facilities within a configurable radius.
3. Retrieve or reuse cached parking records.
4. Filter by vehicle compatibility where that information exists.
5. Calculate actual road-network distances where supported.
6. Rank candidates.
7. Display the top five options.

Each parking card should display:

- Parking name
- Distance from destination
- Estimated driving distance from user
- Parking fee, if known
- Vehicle compatibility, if known
- Verification status
- Availability status
- Navigation button

Clearly distinguish the distance from the destination from the driving distance from the user.

## 6. DSA Requirements

These structures must be implemented in our own code.

Do not substitute library functions for the algorithms we are expected to demonstrate.

### A. Weighted Graph

Implement an adjacency-list graph.

Nodes represent road intersections.

Edges represent road connections.

Edge weights represent distance in meters.

Use real road-network data extracted from OpenStreetMap for the initial selected Karachi areas.

Account for road access restrictions and one-way roads when preparing the driving graph.

Use a separate pedestrian network or suitable pedestrian-accessible edges for walking calculations.

### B. Dijkstra's Algorithm

Implement Dijkstra independently.

Use a min-heap/priority queue.

Requirements:

- Calculate shortest distances.
- Track predecessor nodes.
- Reconstruct shortest paths.
- Handle unreachable destinations.
- Support parking candidate ranking.
- Document algorithmic complexity.

Expected complexity with an adjacency list and binary heap:

O((V + E) log V).

Do not use NetworkX shortest-path functions as the implementation of our Dijkstra algorithm.

### C. Hash Table

Use Python dictionaries for:

- Destination ID lookups.
- Parking ID lookups.
- Graph node lookups.
- OSM ID deduplication.

### D. Trie

Implement a custom Trie for destination autocomplete.

Support:

- Insertion
- Prefix search
- Suggestions

Normalize search text for case-insensitive matching.

### E. Min-Heap

Implement parking ranking using Python heapq.

Rank suitable parking facilities by calculated road distance.

### F. Sorting

Support sorting parking results by:

- Road distance
- Parking fee, when known

Where practical, include a custom merge-sort implementation to demonstrate sorting.

### G. DSA Documentation

Provide a dedicated technical document describing:

- Why each data structure is used.
- How it works.
- Where it is implemented.
- Time complexity.
- Space complexity.
- How it contributes to SmartPark.

Do not create decorative DSA implementations that are disconnected from the actual application.

## 7. Driving and Walking Navigation

This is one of the highest-priority features.

Integrate OpenRouteService through the backend.

Use:

- driving-car for car navigation.
- driving-car or an appropriate supported profile for bike navigation, clearly documenting any limitations.
- foot-walking for pedestrian navigation.

The API key must remain on the backend.

Create route endpoints that return normalized route geometry, distance and duration.

Render the returned GeoJSON in MapLibre.

### Navigation State Machine

Implement a centralized Zustand navigation store.

Use the following states:

- idle
- destination_selected
- driving
- parked
- walking
- arrived

Maintain:

- Current user location.
- Selected destination.
- Selected parking facility.
- Vehicle type.
- Driving route.
- Walking route.
- Navigation status.

Implement actions:

- selectDestination()
- selectParking()
- startDriving()
- confirmParking()
- startWalking()
- completeJourney()
- resetNavigation()

### Driving Mode

Show:

- Car or bike marker.
- User's current position.
- Selected parking marker.
- Muted destination marker.
- Driving route.
- Distance and estimated time.
- Parking details.

### Parking Confirmation

Provide a prominent action:

"I've parked — Start walking"

For the MVP, parking confirmation should be manual.

Optionally use browser geolocation to detect when the user approaches the selected parking facility and display a confirmation prompt.

Do not automatically assume parking has occurred just because the user enters a geographic radius.

### Walking Mode

After confirmation:

- Remove the selected parking marker from the active navigation view.
- Keep the parking coordinates internally as the walking route origin.
- Make the destination marker prominent.
- Replace the vehicle icon with a walking-person icon.
- Remove the driving route.
- Display the walking route.
- Display walking distance and estimated time.
- Show an arrival confirmation.

The parking record itself must not be deleted from the database.

Only its active navigation marker should disappear.

## 8. Database Design

Create PostgreSQL tables for:

### destinations

- id
- name
- category
- address
- location (PostGIS geography/geometry)
- osm_id
- created_at

### parking_spots

- id
- name
- address
- location
- osm_id
- source
- parking_type
- hourly_fee
- supports_car
- supports_bike
- capacity
- available_spaces
- availability_status
- verification_status
- last_verified_at
- created_at
- updated_at

### road_nodes

- id
- location
- metadata

### road_edges

- id
- source_node
- target_node
- distance_meters
- road_type
- access_type
- one_way

### navigation_sessions

- id
- destination_id
- parking_id
- vehicle_type
- navigation_status
- started_at
- parked_at
- completed_at

Create appropriate indexes, including spatial indexes for geographic searches.

Use UUIDs where appropriate and preserve OSM identifiers for external records.

## 9. Backend API

Implement REST endpoints.

### Destinations

GET /api/destinations/search?q=

GET /api/destinations/{id}

### Parking

GET /api/parking/nearby

POST /api/parking/recommendations

GET /api/parking/{id}

### Navigation

POST /api/navigation/drive

POST /api/navigation/walk

POST /api/navigation/confirm-parking

POST /api/navigation/complete

### Administration

GET /api/admin/parking

POST /api/admin/parking

PATCH /api/admin/parking/{id}

DELETE /api/admin/parking/{id}

### System

GET /api/health

Validate all request and response payloads using Pydantic.

Handle errors, missing geographic data, routing provider failures and rate limits.

## 10. Administration

Create a minimal admin interface.

Administrators should be able to:

- View parking facilities.
- Add a parking facility.
- Edit parking information.
- Mark parking as verified.
- Mark parking unavailable.
- Correct coordinates.
- Update vehicle compatibility.
- Update fees and capacity.
- Delete invalid records.

For the MVP, a basic protected admin interface is sufficient.

## 11. Geographic Coverage

Start with selected Karachi areas.

Priority:

1. Bahria University Karachi and surrounding areas.
2. Saddar.
3. Clifton.

Do not attempt to map all of Karachi before the main workflow works.

Build a repeatable data ingestion process.

Cache Overpass and geocoding results.

Do not make external API calls for every map interaction.

Use a small verified seed dataset where necessary, but distinguish it from automatically imported OSM data.

## 12. UI/UX Requirements

The application should look like a modern navigation product.

Avoid:

- Generic admin-dashboard design.
- Excessive gradients.
- Excessive glassmorphism.
- Unnecessary cards.
- Oversized headings.
- Fake traffic indicators.
- Fake live availability.
- Placeholder buttons.
- Decorative features without functionality.

Design a clean, map-first interface.

Desktop:

- Map occupies the majority of the screen.
- Compact left-side search and parking panel.
- Navigation details in a clean contextual panel.

Mobile:

- Full-screen map.
- Search at the top.
- Parking results in a bottom sheet.
- Navigation details in a compact bottom panel.
- Accessible confirmation controls.

Use clear visual distinction between:

- Destination.
- Parking facilities.
- Selected parking.
- Current user position.
- Driving route.
- Walking route.

Ensure the driving-to-walking transition is visually understandable.

## 13. Repository Architecture

Maintain a clear monorepo.

Suggested target:

smartpark/
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── map/
│   │   │   ├── search/
│   │   │   ├── parking/
│   │   │   └── navigation/
│   │   ├── pages/
│   │   ├── stores/
│   │   ├── services/
│   │   ├── hooks/
│   │   └── types/
│   └── package.json
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── core/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── algorithms/
│   │   └── data/
│   ├── tests/
│   └── requirements.txt
│
├── docs/
│   ├── architecture.md
│   ├── algorithms.md
│   ├── database.md
│   └── setup.md
│
├── README.md
└── .gitignore

Adapt this structure to the existing repository rather than duplicating or destroying useful files.

## 14. Development Strategy

Work in the following phases.

### Phase 1 — Repository Audit

Inspect the existing repository.

Document what exists, what can be reused and what needs changing.

Do not implement features before understanding the current codebase.

### Phase 2 — Application Foundation

Configure frontend and backend.

Establish PostgreSQL connectivity.

Create the initial database schema.

Verify frontend/backend communication.

### Phase 3 — Interactive Map

Implement MapLibre or retain Leaflet if migration is unjustified.

Display Karachi.

Implement destination markers, parking markers and geolocation.

### Phase 4 — Geographic Search

Implement destination geocoding.

Implement Overpass parking discovery.

Normalize and cache results.

Display actual geographic parking locations.

### Phase 5 — DSA Engine

Implement Trie, graph, Dijkstra, hash-based lookups and heap ranking.

Integrate the algorithms with the parking recommendation endpoint.

### Phase 6 — Navigation

Implement driving directions.

Implement walking directions.

Render route geometry.

Display distance and ETA.

### Phase 7 — Navigation Transition

Implement the complete parking confirmation workflow.

Verify that the map, route and markers correctly transition from driving to walking.

### Phase 8 — Administration

Implement parking management and verification.

### Phase 9 — Testing and Deployment

Test the complete journey.

Fix frontend and backend errors.

Deploy the application.

Write documentation.

## 15. Testing Requirements

At minimum, test:

- Destination search.
- Trie prefix search.
- Parking discovery.
- OSM result deduplication.
- Graph construction.
- Dijkstra shortest path.
- Unreachable graph nodes.
- Heap ranking.
- Vehicle filtering.
- Parking recommendation API.
- Driving route retrieval.
- Walking route retrieval.
- Parking confirmation.
- Navigation state transitions.
- Admin parking CRUD.

Test the complete user journey, not just individual functions.

## 16. Strict Implementation Rules

1. Do not generate the entire application in one enormous file.
2. Do not overwrite working components without inspecting them.
3. Do not create fake geographic coordinates for real-world locations.
4. Do not invent parking facilities and present them as actual.
5. Clearly identify demonstration data.
6. Do not claim real-time availability without a real data source.
7. Do not expose API keys in frontend code.
8. Do not rely on external libraries for the custom Dijkstra, Trie or heap implementations.
9. Do not use external routing results as proof that our Dijkstra implementation works.
10. Do not introduce unnecessary infrastructure.
11. Preserve a working application after each development phase.
12. Write meaningful tests.
13. Keep the README updated.
14. Do not leave non-functional UI controls.
15. Respect the licenses and attribution requirements of all geographic data providers and reused code.

## 17. Expected Final Product

The final MVP must allow someone to:

- Open SmartPark in a browser.
- Search for a real destination in Karachi.
- Discover nearby mapped parking facilities.
- See those locations on an interactive map.
- Choose a car or bike.
- Get ranked parking recommendations.
- Select a parking facility.
- Navigate to it using driving directions.
- Confirm parking.
- Watch the parking marker disappear.
- Watch the destination marker become active.
- See the vehicle icon transition into a walking icon.
- Follow pedestrian directions to the destination.
- Complete the journey.

It must also demonstrate the actual implementation of the required DSA concepts.

## 18. How You Should Work

Act as a senior full-stack engineer responsible for delivering a working MVP under a limited academic project timeline.

Do not simply produce a technical explanation or a list of suggested files.

Actually inspect and modify the repository.

Start by auditing the existing codebase and returning:

1. Current architecture.
2. Reusable functionality.
3. Required architectural changes.
4. Dependency changes.
5. Implementation sequence.
6. Risks and blockers.

Then begin implementation phase by phase.

Do not stop after producing a plan.

Prioritize a working end-to-end user journey over secondary features.

If a third-party service requires credentials, implement the integration, document the required environment variables and provide a useful local fallback or clear configuration error.

At the end of each phase:

- Run the relevant tests.
- Check for build errors.
- Verify that existing functionality still works.
- Document what has been completed.
- Identify the next implementation task.

The ultimate goal is a polished, functional SmartPark MVP that can be demonstrated to university instructors and showcased publicly as a real software product.

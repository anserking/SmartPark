# SmartPark MVP and DSA Project Report

## 1. Project summary

**SmartPark** is a web application MVP that helps users find parking near a
destination in Karachi. A user searches for a destination, reviews nearby
parking facilities, chooses a suitable option, and can navigate by car to the
parking facility and then continue on foot.

The project combines a working product flow with a set of implemented and
tested data structures and algorithms. Some DSA components are demonstrators
or prepared functionality rather than part of the current live recommendation
path. This distinction is described below so the project can be presented
accurately.

## 2. Problem and goal

Finding a parking facility close to a destination can be inconvenient,
especially when the user also needs directions for the journey from the parking
facility to the destination. SmartPark aims to bring destination search,
parking discovery, vehicle compatibility, and route guidance into one
interface.

The project goal is to deliver a usable MVP and demonstrate how data structures
and algorithms can support operations such as searching, representing roads,
finding shortest paths, filtering, and ranking candidates.

## 3. MVP scope

The current MVP includes:

- Destination search and suggestions using Google Places.
- Nearby parking discovery using Google Places, with a text-search supplement
  for named car parks.
- Parking recommendations filtered by known vehicle compatibility and ranked
  by straight-line distance to the destination.
- A map showing the user's starting point, destination, parking facilities,
  and route layers.
- A selectable starting location, using the user's location, place search, or
  a map pin.
- A guarded navigation flow: drive to parking, confirm parking, walk to the
  destination, and mark arrival.
- Admin tools for managing parking records, including verification and
  availability updates.
- An installable Progressive Web App (PWA) shell.

### MVP limitations

- Google-provided parking facilities do not provide live occupancy data in this
  app. Their availability is shown as unknown unless maintained through
  SmartPark administration.
- The active parking recommendation distance is straight-line distance, not
  road-network distance.
- Driving and walking directions are provided by Google Routes.
- The offline PWA caches the application shell; search, directions, and map
  tiles require an internet connection.
- Motorcycle journeys currently use Google's drive mode and do not guarantee
  motorcycle-specific restrictions.

## 4. Architecture and technologies

| Layer | Technologies and responsibility |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Zustand, and Google Maps JavaScript API |
| Backend API | Python, FastAPI, and Pydantic; provides destination, parking, route, and administration endpoints |
| Persistence | PostgreSQL with PostGIS, accessed through SQLAlchemy; Alembic manages schema migrations |
| External geographic services | Google Places for destination and parking discovery; Google Routes for driving and walking directions |
| Tests | Frontend tests/build and backend pytest suite, including focused algorithm tests |

The API also has road-network ingestion and storage code for OpenStreetMap
road data. That capability does not mean the active Google-based recommendation
endpoint currently uses that network.

## 5. Main user flow

1. The user enters a destination in the frontend.
2. The backend searches Google Places and returns destination suggestions.
3. After the user selects a destination, SmartPark requests nearby parking.
4. The backend combines Google facilities with eligible admin-maintained
   facilities, removes duplicate facilities, filters known vehicle
   incompatibilities, and selects a nearby distance band.
5. The remaining candidates are ranked by straight-line distance; the frontend
   displays the results on the map.
6. Google Routes provides driving and walking routes for the selected journey.
7. The user advances through the drive, park, walk, and arrive stages.

## 6. DSA concepts and code locations

### 6.1 Weighted graph represented by adjacency lists

**Code:** [`backend/app/algorithms/graph.py`](../backend/app/algorithms/graph.py)

`WeightedGraph` stores each road node in a dictionary whose value is a list of
weighted outgoing edges. Each edge stores a destination node and its distance.
The graph builder also applies travel-mode access and one-way rules.

- Graph representation: `WeightedGraph` and `_adjacency`.
- Edge insertion: `add_edge`.
- Mode-aware road construction: `build_weighted_graph`.
- Storage complexity: **O(V + E)** for V nodes and E edges.
- Appending an edge is **O(1)** on average.

### 6.2 Dijkstra's shortest-path algorithm and binary heap

**Code:** [`backend/app/algorithms/dijkstra.py`](../backend/app/algorithms/dijkstra.py)

`dijkstra_tree` calculates shortest distances from a source node. Python's
`heapq` maintains the pending nodes by smallest known distance. The algorithm
records predecessors, and `path_to` follows them to reconstruct a route.

- Algorithm: `dijkstra_tree`.
- Priority queue: `heapq.heappop` and `heapq.heappush`.
- Path reconstruction: `ShortestPathTree.path_to`.
- Time complexity: **O((V + E) log V)** with a binary heap.
- Extra space: **O(V)** for distances, predecessors, and the shortest-path
  result (the heap can also hold pending entries).

### 6.3 Min-heap for parking-candidate ranking

**Code:** [`backend/app/algorithms/ranking.py`](../backend/app/algorithms/ranking.py)

`rank_parking_candidates` filters candidates known to be incompatible, ignores
unreachable graph nodes, and uses a min-heap to return candidates in increasing
road-distance order. It retains each candidate's path.

- Candidate ranking: `rank_parking_candidates`.
- Heap insertion and removal: `heapq.heappush` and `heapq.heappop`.
- For C candidates, heap construction is **O(C log C)**; retrieving k results
  takes up to **O(k log C)** additional time.
- Extra candidate-heap space: **O(C)**.

### 6.4 Trie for prefix search

**Code:** [`backend/app/algorithms/trie.py`](../backend/app/algorithms/trie.py)

`Trie` stores normalized names character by character. `prefix_search` follows
the prefix through the Trie, then collects matching values up to a requested
limit. Normalization makes matching case-insensitive and handles extra
whitespace.

- Insertion: `insert`.
- Prefix lookup and suggestion collection: `prefix_search` and `_collect`.
- Insert/search time: **O(m)** for a string or prefix of length m.
- Suggestion enumeration: **O(v + r)**, where v is the number of visited Trie
  nodes and r is the number of returned suggestions.
- Space: **O(total characters stored)**.

### 6.5 Hash tables / dictionaries

**Examples:**

- [`backend/app/services/google_places.py`](../backend/app/services/google_places.py):
  a dictionary keyed by Google place ID deduplicates results.
- [`backend/app/api/parking.py`](../backend/app/api/parking.py):
  dictionaries collect parking details by ID and support candidate lookup.
- [`backend/app/algorithms/graph.py`](../backend/app/algorithms/graph.py):
  a dictionary stores graph adjacency lists.
- [`backend/app/algorithms/trie.py`](../backend/app/algorithms/trie.py):
  dictionaries store each Trie node's character children.

Dictionary lookup and insertion are **O(1) on average** and **O(n) in the
worst case**.

### 6.6 Merge sort

**Code:** [`backend/app/algorithms/sorting.py`](../backend/app/algorithms/sorting.py)
and [`backend/app/algorithms/ranking.py`](../backend/app/algorithms/ranking.py)

The project implements recursive merge sort. It splits a sequence, sorts each
half, and merges the halves. The merge uses `<=`, preserving the original order
of equal-key items, so the sort is stable. `sort_parking_by_fee` uses it to
order known fees before unknown fees.

- Time complexity: **O(n log n)**.
- Extra space: **O(n)**.
- Fee-sort wrapper: `sort_parking_by_fee`.

## 7. Implemented versus currently used in the live flow

This distinction is important when presenting the project:

| Component | Implemented and tested? | Used by current MVP flow? |
|---|---:|---|
| Dictionary/hash-table lookups and Google-result deduplication | Yes | Yes |
| Candidate filtering and built-in sorting by straight-line distance | Yes | Yes |
| Weighted graph and road-network construction | Yes | Not by the current recommendation request |
| Dijkstra shortest paths | Yes | Not by the current recommendation request |
| Min-heap graph-based parking ranking | Yes | Not by the current recommendation request |
| Trie prefix search | Yes | No; destination suggestions currently come from Google Places |
| Custom merge sort for parking fees | Yes | No; it is not called by the active recommendation endpoint |

**Why Dijkstra is not currently used by the live recommendation endpoint:**
the endpoint calls `rank_parking_recommendations` with empty `node_locations`
and `edges`. The service therefore takes its straight-line fallback. The
graph-based service and algorithm components exist, but this request does not
load the stored road network into them.

The active candidate ranking uses Python's built-in list sort. This should not
be described as the custom merge-sort implementation.

## 8. Testing

Focused DSA tests are in
[`backend/tests/test_algorithms.py`](../backend/tests/test_algorithms.py).
They cover:

- Trie case-insensitive prefix suggestions and invalid limits.
- Dijkstra shortest paths, reconstructed paths, and unreachable nodes.
- One-way roads and mode-specific road access.
- Filtering incompatible and unreachable parking candidates.
- Stable merge-sort ordering and fee ordering, including unknown fees.

Backend tests can be run from the `backend` directory:

```powershell
python -m pytest -q
```

The frontend build and tests are documented in the root
[`README.md`](../README.md).

## 9. Suggested live demonstration

1. Search for a destination and show the returned suggestions.
2. Select it, display nearby parking facilities, and explain the current
   straight-line ranking.
3. Show how a dictionary removes duplicate place IDs or how vehicle
   compatibility filtering works.
4. Open `test_algorithms.py` and show a small graph where Dijkstra finds a
   shorter multi-edge path than a direct alternative.
5. Show the Trie prefix test and stable merge-sort test.
6. Explicitly explain that the graph-based algorithms are implemented and
   tested, but the live recommendation endpoint currently uses a straight-line
   fallback.

## 10. Short presentation script

> “SmartPark is a parking discovery and navigation MVP for Karachi. A user
> searches for a destination, sees nearby parking, and can navigate by car and
> then on foot. For the DSA part, I implemented an adjacency-list weighted
> graph, Dijkstra's shortest-path algorithm using a binary heap, a min-heap for
> candidate ranking, a Trie for prefix search, hash-table-based lookups and
> deduplication, and stable merge sort for fee ordering. I wrote tests for
> these structures and edge cases such as unreachable nodes, one-way roads,
> vehicle compatibility, and equal sort keys. In the current MVP, hash-table
> lookups and straight-line candidate sorting are active; the Trie and
> graph-based shortest-path features are implemented and tested but are not
> currently connected to the live search/recommendation flow.”

## 11. Suggested approval question for the instructor

> “I have completed the SmartPark MVP and would like to submit it for the DSA
> course. It includes a tested implementation of graphs, Dijkstra's algorithm,
> heaps, a Trie, hash-table lookups, and merge sort, alongside a working
> parking-discovery application. Some of those algorithms are demonstrated in
> focused tests rather than used by the current live MVP flow. Does this meet
> the course requirement, or should I integrate one of the graph or Trie
> algorithms into the live feature before approval?”

## 12. Project references

- [Root README](../README.md): MVP feature list, architecture, setup, and known
  limits.
- [Algorithm documentation](./algorithms.md): implemented algorithm summaries
  and complexity table.
- [Backend README](../backend/README.md): API behavior, road-network import,
  external services, and backend setup.
- [Algorithm tests](../backend/tests/test_algorithms.py): examples and expected
  behavior for the DSA components.

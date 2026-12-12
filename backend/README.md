# SmartPark API

## Local setup

Requires Python 3.11+ and a PostgreSQL database with PostGIS enabled. A hosted
PostGIS-compatible database such as Neon is suitable.

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Set `DATABASE_URL` in `.env` to a PostgreSQL connection string. Set a long,
random `ADMIN_API_KEY` before exposing the administration API. Configure
`GOOGLE_MAPS_API_KEY` for Places API (New) destination and parking searches.
Configure `CORS_ORIGINS` as a JSON array containing the frontend origins. The initial
migration creates the PostGIS extension and SmartPark tables; the database role
must be allowed to create the extension or the extension must already be
installed.

```powershell
alembic upgrade head
uvicorn app.main:app --reload --port 8002
```

The health endpoint is `http://localhost:8002/api/health`. It checks both the
API and its database connection.

## Karachi road network

After applying the database migrations, run the repeatable, bounded import from
the `backend` directory:

```powershell
python -m app.ingest_road_network
```

The importer geocodes Bahria University Karachi, Saddar, and Clifton, then
retrieves OSM roads within a 2 km radius of each result. It stores OSM
intersection IDs and directed segments with calculated distances and
mode-specific access tags. It downloads and validates all three regions before
atomically replacing the existing road-network tables. Run it manually when
refreshing OSM data; normal map interactions do not make these requests.

## Destination search

`GET /api/destinations/search` searches Google Places (New) and returns
transient suggestions. It does not store Google place names or addresses.

| Parameter | Requirement |
| --- | --- |
| `q` | Required; 2–150 characters |
| `limit` | Optional; 1–10, defaults to 5 |
| `latitude` and `longitude` | Optional location bias; provide both together |

Search results contain an ID, name, category, address, latitude/longitude, and the
Google `placeId`. Place IDs may be kept (names and addresses may not), so the
browser stores only IDs for recent and saved places and looks them up again with
`GET /api/destinations/place/{place_id}`, which returns the same shape.
`GET /api/destinations/{id}` only retrieves older stored destinations. Provider
rate limits return `429` and may include `Retry-After`; other provider failures
return `502`.

## Parking search and recommendations

`GET /api/parking/search` fetches Google Places parking facilities
near the requested coordinates. It accepts `latitude`, `longitude`,
`radius_meters` (100–50000, default 1500), and `limit` (1–50, default 10).
Results include Google place details and a clearly labeled straight-line
distance; it does not imply live availability.

`GET /api/parking/recommendations` accepts destination `latitude` and
`longitude`, `vehicle_type` (`car` or `bike`), an optional paired
`user_latitude`/`user_longitude`, optional `destination_name`, `radius_meters`
(100–50000, default 2000), and
`limit` (1–5, default 5). Explicitly incompatible parking is excluded. Results
include destination distance, optional straight-line distance from the user,
known fee, verification state, availability state, and data source. When Google
provides them, results also carry `rating`, `ratingCount`, `openingHours`
(`openNow` plus one description per weekday, Monday first) and up to three
`photos` references with author credits. Places Google reports as closed are
ranked below open or unknown ones but are not hidden. These fields use a
higher-priced Places tier, so they are requested only for parking lookups, never
for destination search. Distance
methods are explicit: active Google parking recommendations use `straight_line`.
The driving and walking route endpoints return actual Google road paths.

`GET /api/places/photo?name=…&max_width=…` streams one place photo (64–1200 px
wide) using the server-side key, so the key never reaches the browser. `name`
must be a `places/{id}/photos/{id}` reference from a recommendation. Responses
are cached privately in the browser for an hour; nothing is stored on the server.
When a destination name is provided, a Google text search supplements Nearby
Search to find named car parks classified under other place types. Results are
restricted to the nearest populated band: 300 m, then 600 m, 1 km, then 2 km.

Google facilities are marked unverified with availability unknown.
Admin-maintained database records are included in recommendations.
Provider rate limits return `429`; other provider failures return `502`.

## Parking administration

Set `ADMIN_API_KEY` in the backend environment. Every `/api/admin/parking`
request requires `Authorization: Bearer <ADMIN_API_KEY>`. If no key is
configured, the API returns `503` and remains disabled.

- `GET /api/admin/parking` lists records.
- `POST /api/admin/parking` creates a record.
- `PATCH /api/admin/parking/{id}` edits fields, verifies a record, or changes
  its availability.
- `DELETE /api/admin/parking/{id}` removes a record.

The `/admin` frontend prompts for the key and keeps it only in page memory. Use
HTTPS in production and rotate the key if it is exposed.

## Driving and walking routes

Set `GOOGLE_MAPS_API_KEY` in the backend `.env` file. The key is sent only
from the backend and is never returned to the frontend.

`POST /api/routes/{mode}` returns `steps` (instruction, optional second line, maneuver, distance,
start and end) and `trafficAware`. Car and bike requests use `TRAFFIC_AWARE` routing, so their
duration reflects current traffic; walking does not.

Recommendations also try one batched Routes matrix request for the user's drive time to each
option (`userDriveSeconds`, `userDriveMeters`). It needs the Routes matrix method to be enabled for
the key; when it fails, those fields are null and the response is otherwise unchanged.

`POST /api/routes/{mode}` accepts `car`, `bike`, or `walk`:

```json
{
  "origin": { "latitude": 24.86, "longitude": 67.01 },
  "destination": { "latitude": 24.87, "longitude": 67.02 }
}
```

The response contains a GeoJSON `LineString`, `distanceMeters`, and
`durationSeconds`. Car and motorcycle (`bike`) routes use Google Routes
`DRIVE`; walking routes use `WALK`. Bike routes do not model motorcycle-only
restrictions or guarantees. Missing credentials return `503`, provider rate
limits return `429`, and other provider failures return `502`.

## Geographic providers

The active journey uses Google Places and Google Routes. Google place content
is returned transiently and not cached or stored by SmartPark. The older Photon
and Overpass code remains for legacy data imports and is not called by the
destination, parking, or route endpoints.

## Tests

```powershell
python -m pytest -q
```

## Production container

Build the API image from the `backend` directory. Configure environment values
through the hosting provider; do not copy `.env` into the image. Apply
`python -m alembic upgrade head` as a release/pre-deploy step before starting
`uvicorn app.main:app --host 0.0.0.0 --port 8000`.

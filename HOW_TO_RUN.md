# Run and deploy SmartPark

See [README.md](./README.md) for the architecture and complete local setup.
This guide covers the Windows commands and deployment checklist.

## Local development

### Backend

Use Python 3.11+ and a hosted PostgreSQL/PostGIS database.

```powershell
Set-Location backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Configure `DATABASE_URL` in `backend\.env`. Set `ADMIN_API_KEY` to a long,
random value and `GOOGLE_MAPS_API_KEY` for server-side Places and Routes
requests. `CORS_ORIGINS`
should include the frontend origin for direct cross-origin production calls.

```powershell
python -m alembic upgrade head
python -m uvicorn app.main:app --reload --port 8002
```

### Frontend

In another terminal:

```powershell
Set-Location E:\React\SmartPark
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Vite proxies `/api` to `http://localhost:8002` during development, avoiding
browser CORS configuration. Set `VITE_API_PROXY_TARGET` in `.env.local` if the
backend uses another host or port. Open `http://localhost:5173`.
Set `VITE_GOOGLE_MAPS_API_KEY` in `.env.local` for the Google map. The same
demo key may be used in both env files; it will be visible in the browser.
Enable Maps JavaScript API, Places API (New), and Routes API in the Google Cloud project,
and configure billing, quotas, and appropriate key restrictions. If Vite
chooses port 5174, open `http://localhost:5174` and include that origin in
`CORS_ORIGINS` when calling the API directly.

### Tests

```powershell
npm test
npm run build
Set-Location backend
.\.venv\Scripts\python.exe -m pytest -q
```

## Production deployment (Vercel)

SmartPark deploys to Vercel as one project: the Vite build is served as static files and the
FastAPI backend runs as a single Python function (`api/index.py`) behind `/api/*`. Everything is on
one origin, so no CORS setup or API base URL is needed. `vercel.json` holds the routing, the cache
headers and the function settings.

### One-time setup

1. **Database.** Use a hosted PostGIS database such as Neon. For the app use its *pooled*
   connection string (the code switches to no local pool and no prepared statements on Vercel).
   Run the migrations once from your machine with the *direct* connection string:

   ```powershell
   Set-Location backend
   $env:DATABASE_URL = "postgresql+psycopg://USER:PASSWORD@HOST/DB?sslmode=require"
   .\.venv\Scripts\python.exe -m alembic upgrade head
   ```

2. **Google Cloud.** Enable Maps JavaScript API, Places API (New) and Routes API (including the
   Route Matrix method, which powers drive times on the parking cards). Create two keys:
   - *Browser key* (`VITE_GOOGLE_MAPS_API_KEY`): restrict by HTTP referrer to your production domain
     and, if you use previews, your `*.vercel.app` preview pattern. Restrict it to Maps JavaScript API.
   - *Server key* (`GOOGLE_MAPS_API_KEY`): restrict by API (Places, Routes). Vercel has no fixed IP
     addresses, so an IP restriction would block it. Set a daily quota and a budget alert; ratings,
     hours and photos use a higher-priced Places tier.
   Also create a **Map ID** (Map Management) and use it as `VITE_GOOGLE_MAP_ID`.

3. **Vercel project.** Import the repository. Leave the root directory as the repository root. The
   framework, install command (`npm ci`), build command and output directory come from `vercel.json`.

4. **Environment variables** (Production, and Preview if you want previews to work):

   | Variable | Where it is used | Notes |
   | --- | --- | --- |
   | `DATABASE_URL` | function | Pooled connection string, `postgresql+psycopg://…` |
   | `GOOGLE_MAPS_API_KEY` | function | Server key |
   | `ADMIN_API_KEY` | function | Long random value; protects `/admin` writes |
   | `ENVIRONMENT` | function | `production` |
   | `VITE_GOOGLE_MAPS_API_KEY` | build | Browser key (public by design) |
   | `VITE_GOOGLE_MAP_ID` | build | Map ID from Google Cloud |

   `VITE_*` variables are baked into the build, so redeploy after changing them. Never put the
   admin key or the server key in a `VITE_*` variable.

5. **Deploy**, then check: `/api/health` returns `{"status":"ok"}`, search a destination, open the
   parking list, start a drive, and open `/admin` with the admin key.

### Notes

- Function limits depend on your Vercel plan. `vercel.json` asks for 30 seconds; a recommendation
  call normally takes 1–3 seconds (two or three Google requests). Lower `maxDuration` if your plan
  caps it below 30.
- Responses from a function are limited to 4.5 MB; place photos are capped at 1200 px wide, well
  under that.
- The service worker (`public/sw.js`) caches the app shell and built assets only. `/api/*` and
  Google requests always go to the network. `vercel.json` serves `sw.js` uncached so updates ship.
- The root `Dockerfile` and `backend/Dockerfile` still work if you ever host elsewhere. Netlify and
  Render configuration was removed.

### Checking a release before it goes out

```powershell
npm test            # unit tests
npm run build       # type check and production build
npm run test:e2e    # Playwright journey on the production build (phone and desktop, light and dark)
Set-Location backend; .\.venv\Scripts\python.exe -m pytest -q
```

On a machine without Edge, run `npx playwright install chromium` and set `PW_CHANNEL=chromium`.

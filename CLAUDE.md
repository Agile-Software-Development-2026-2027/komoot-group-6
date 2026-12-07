# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

A Komoot-style hiking/outdoor app. Two independent pnpm projects (no root package.json, `packageManager: pnpm@12.15.0`):

- `backend/` — Express 5 API (ESM, `"type": "module"`), uses Supabase for auth.
- `frontend/` — React 19 + Vite + react-router-dom 7 app with a MapLibre map (`react-map-gl/maplibre`, MapTiler "outdoor-v2" vector style). Planned addition (see `Tecnologies/MapTecnologies.md`): RGB DEM for 3D terrain.

Code comments, tests and UI-adjacent docs are written in Italian; match that when editing nearby code.

## Commands

Backend (run from `backend/`):
- `pnpm dev` — start with `node --watch src/server.js`
- `pnpm start` — start without watch
- `pnpm test` — `vitest run` (all tests)
- `pnpm exec vitest run tests/register.test.js` — single test file; add `-t "name"` to filter by test name

Frontend (run from `frontend/`):
- `pnpm dev`, `pnpm build`, `pnpm lint`, `pnpm preview`
- `pnpm test` — `vitest run` (jsdom + Testing Library; config is the `test` block in `vite.config.js`)
- `pnpm exec vitest run src/map/hideLayers.test.js` — single test file

Env files: copy `backend/.env.example` → `backend/.env` (`PORT`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `FRONTEND_URL` — the latter is the sole CORS origin) and `frontend/.env.example` → `frontend/.env` (`VITE_API_URL`, e.g. `http://localhost:3000/api`; `VITE_MAPTILER_API_KEY`).

## Backend architecture

`src/server.js` boots `src/app.js` (which exports the Express app, so tests import `app` directly with supertest). All routes are mounted under `/api` via `routes/index.js`; `auth.js` (register) and `login.js` (login, logout, me, refresh, forgot/reset-password) are both mounted at `/api/auth`. Pattern per endpoint: route → `validate*` middleware → controller in `controllers/`. Errors go through `middlewares/errorHandler.js` and are returned as `{ error: '...' }` (the frontend relies on this shape).

There is no own user database or JWT signing: auth is delegated to Supabase (`config/supabase.js`, anon key, `persistSession`/`autoRefreshToken` disabled since the server is stateless). `requireAuth` reads the `Bearer` token and validates it with `supabase.auth.getUser(token)`, setting `req.user` and `req.token`.

GPX: `POST /api/gpx/parse` (`routes/gpx.js`) is protected by `requireAuth`, then `middlewares/uploadGpx.js` (multer, in-memory, single file in the `file` field, `.gpx` only, 5 MB max), then `controllers/gpxController.js`, which calls `utils/parseGpx.js` (`@xmldom/xmldom` + `@tmcw/togeojson`; keeps only line geometries, drops waypoints). It returns GeoJSON; `GpxParseError` codes map to 400/422. Nothing is stored — parsing is stateless.

Trails: `GET /api/trails?bbox=minLng,minLat,maxLng,maxLat` (start points in the area, as a GeoJSON FeatureCollection of Points) and `GET /api/trails/:id` (one trail with its full route, or 404) are public (no `requireAuth`). Flow: `routes/trails.js` → `validateTrailQuery.js` (sets `req.bbox`; ids must be UUIDs) → `controllers/trailsController.js` → `services/trailsService.js`, which calls the Supabase RPCs `trails_in_bounds` and `get_trail` and maps rows to GeoJSON features (the service throws on Supabase errors; `errorHandler` answers 500). Routes more specific than `/:id` must be declared above it. The SQL for the table, RPCs and demo data is in `database/` (`trails_read.sql`, `seed_trails_rende.sql`), run manually in Supabase. The frontend reads them through `services/trailsService.js`.

Profile: `routes/profile.js` (all behind `requireAuth`, queries run as the user via `supabaseAsUser(req.token)` so RLS applies) has saved/completed trails and `GET`/`PUT /api/profile/visibility` (`{ isPublic }`, column `profiles.is_public`, private by default; SQL in `database/profiles_visibility.sql`, run manually in Supabase). `GET /api/profile/users/:username` returns a user's public page (level, points, completed trails; 404 unknown, 403 private unless it is the caller's own). Other users' completed trails are read only through the `get_public_profile_completed` RPC (`database/public_profile_page.sql`, run manually), since RLS shows each user only their own. The frontend page is `/users/:username` (`PublicProfilePage`), linked from the `@username` in the profile search dialog; opening your own username redirects to `/profile`.

Tests (`backend/tests/`) mock `../src/config/supabase.js` with `vi.mock` (no real Supabase calls).

## Frontend architecture

- Routing (`App.jsx`): `/register`, `/login`, `/auth/confirm` are public; `/` (HomePage, which embeds the map in a bordered box), `/profile` and `/users/:username` (public profile of another user) sit under `ProtectedRoute`; `/map` is kept only as a redirect to `/`. Unknown URLs redirect to `/`. `main.jsx` wraps the app in `BrowserRouter` → `AuthProvider`.
- Auth (`context/AuthProvider.jsx`, consumed via `useAuth`): the Supabase session (`access_token`/`refresh_token`) is stored in `localStorage` under `auth.session` and mirrored in a ref so callbacks see the latest value. On startup it validates the stored token via `/auth/me`, falling back to refresh. Use `authFetch` (not `apiRequest`) for protected endpoints: it attaches the token and, on a 401, refreshes once and retries.
- HTTP (`services/api.js`): `apiRequest` throws `ApiError` (with `.status`; status `0` = server unreachable). `services/authService.js` / `loginService.js` wrap the endpoints.
- Map (`components/MapView/`, `map/`, `config/map.config.js`): `map.config.js` holds the MapTiler style URLs, default center/zoom (pitch locked at 0), and `HIDDEN_BASE_LAYERS` — style layers hidden by name before load via `map/hideLayers.js` (hidden, not removed, so they can be re-enabled). `map/useLayerEvents.js` is the hook for click/hover-cursor handling on a layer. `UserLocationControl` handles browser geolocation and the user marker. `MapView` fills its parent (`height: 100%`), so the container sets the size; map overlays (tracks, popups) go in as `children` of `<MapView>`. `TrackLayer` draws a GeoJSON line beneath the first text label (via `map/useFirstLabelLayerId.js`) plus a wider invisible `<id>-hit` layer so the thin line is easy to click. `HomePage` shows the trails of the visible area: `TrailsInView` calls `getTrailsInBounds` on start and after every `moveend` (debounced, stale responses dropped) and `TrailStartsLayer` draws the start points (layer `trail-starts`). Clicking a dot loads the full route with `getTrail`, draws it with `TrackLayer`, fits the map to it (`FitToTrack`) and then opens `TrackPopup` (data from the list properties: length, ascent, descent, max elevation, estimated time, difficulty). The popup is anchored above the start point; it measures itself and calls `map.panBy` (offset from `utils/panToFit.js`) so it is never cut off by the map box. The frontend has no GPX upload UI or call to `/gpx/parse`, and nothing the user uploads is persisted.

## Workflow (from README)

- `main` is protected; all changes via small PRs (<200 lines), squash-merged, needing one approval and green CI.
- PR titles start with the Jira key, e.g. `SCRUM-32 Add register endpoint`.
- `.github/workflows/ci.yml` job `test` is a required check — do not rename it. It installs with `pnpm install --frozen-lockfile` (so commit lockfile changes), then runs backend tests, frontend build, and frontend tests on Node 22.

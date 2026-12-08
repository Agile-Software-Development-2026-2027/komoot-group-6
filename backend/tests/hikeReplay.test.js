import { createClient } from '@supabase/supabase-js';
import request from 'supertest';
import { beforeEach, expect, it, vi } from 'vitest';
import app from '../src/app.js';
import { supabase, supabaseAsUser } from '../src/config/supabase.js';
import { scaleTimes } from '../src/controllers/hikeReplayController.js';

vi.mock('../src/config/supabase.js', () => ({
  supabase: { auth: { getUser: vi.fn() } },
  supabaseAsUser: vi.fn(),
}));

const USER_ID = '0ccf0000-0000-4000-8000-000000000001';
const OTHER_ID = '0ccf0000-0000-4000-8000-000000000002';
const TRAIL_ID = '7a1f0000-0000-4000-8000-000000000009';
const dataFetch = vi.fn();

// Percorso di tre punti: un tratto in piano e uno in salita
const ROUTE = {
  type: 'LineString',
  coordinates: [[16.2, 39.3, 200], [16.21, 39.3, 200], [16.22, 39.3, 400]],
};

const openReplay = (username = 'alba_trek', trailId = TRAIL_ID) => request(app)
  .get(`/api/profile/users/${encodeURIComponent(username)}/completed-trails/${trailId}/replay`)
  .set('Authorization', 'Bearer access-123');

const profile = (overrides = {}) => ({
  id: OTHER_ID, username: 'alba_trek', level: 3, is_public: true, ...overrides,
});

// Risponde alle richieste a Supabase in base al percorso
function mockDb({ owner = profile(), completed = [], ownCompletion = null, trail = { route_geojson: ROUTE } } = {}) {
  dataFetch.mockImplementation(async (input) => {
    const { pathname } = new URL(input);
    if (pathname === '/rest/v1/profiles') return Response.json(owner ? [owner] : []);
    if (pathname === '/rest/v1/rpc/get_public_profile_completed') return Response.json(completed);
    if (pathname === '/rest/v1/completed_trails') return Response.json(ownCompletion ? [ownCompletion] : []);
    if (pathname === '/rest/v1/trails') return Response.json(trail ? [trail] : []);
    throw new Error(`unexpected request ${pathname}`);
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  supabase.auth.getUser.mockResolvedValue({ data: { user: { id: USER_ID } }, error: null });
  supabaseAsUser.mockReturnValue(createClient('https://replay.example.test', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: dataFetch },
  }));
});

it('richiede autenticazione', async () => {
  const res = await request(app).get(`/api/profile/users/alba_trek/completed-trails/${TRAIL_ID}/replay`);
  expect(res.status).toBe(401);
});

it('rifiuta un trail id non valido', async () => {
  const res = await openReplay('alba_trek', 'not-a-uuid');
  expect(res.status).toBe(400);
  expect(dataFetch).not.toHaveBeenCalled();
});

it('risponde 403 per il profilo privato di un altro utente', async () => {
  mockDb({ owner: profile({ is_public: false }) });
  const res = await openReplay();
  expect(res.status).toBe(403);
});

it('risponde 404 se il trail non è stato completato', async () => {
  mockDb({ completed: [] });
  const res = await openReplay();
  expect(res.status).toBe(404);
  expect(res.body).toEqual({ error: 'Completed hike not found' });
});

it('riscala i tempi stimati sulla durata registrata di un profilo pubblico', async () => {
  mockDb({
    completed: [{ trail_id: TRAIL_ID, completed_at: '2026-03-01T10:00:00Z', duration_sec: 3600, duration_is_estimated: false }],
  });

  const res = await openReplay();

  expect(res.status).toBe(200);
  expect(res.body.durationSec).toBe(3600);
  expect(res.body.isEstimated).toBe(false);
  expect(res.body.times).toHaveLength(3);
  expect(res.body.times[0]).toBe(0);
  expect(res.body.times[2]).toBe(3600);
  // la salita (secondo tratto) dura più del piano
  expect(res.body.times[2] - res.body.times[1]).toBeGreaterThan(res.body.times[1]);
});

it('usa la stima completa per il proprio completamento senza durata', async () => {
  mockDb({ owner: profile({ id: USER_ID, is_public: false }), ownCompletion: { trail_id: TRAIL_ID, duration_sec: null } });

  const res = await openReplay();

  expect(res.status).toBe(200);
  expect(res.body.isEstimated).toBe(true);
  expect(res.body.durationSec).toBeGreaterThan(0);
  const urls = dataFetch.mock.calls.map(([input]) => new URL(input));
  expect(urls.map((url) => url.pathname)).not.toContain('/rest/v1/rpc/get_public_profile_completed');
  const own = urls.find((url) => url.pathname === '/rest/v1/completed_trails');
  expect(own.searchParams.get('select')).toBe('trail_id,duration_sec,duration_is_estimated');
});

it('segnala come stimata una durata salvata senza GPX (duration_is_estimated)', async () => {
  mockDb({
    completed: [{ trail_id: TRAIL_ID, completed_at: '2026-03-01T10:00:00Z', duration_sec: 3600, duration_is_estimated: true }],
  });

  const res = await openReplay();

  expect(res.status).toBe(200);
  expect(res.body.durationSec).toBe(3600);
  expect(res.body.times[2]).toBe(3600);
  expect(res.body.isEstimated).toBe(true);
});

it('scaleTimes gestisce anche i MultiLineString', () => {
  expect(scaleTimes([[0, 10], [10, 20]], 2)).toEqual([[0, 20], [20, 40]]);
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

// mock supabase auth and user client before importing the express app
vi.mock('../src/config/supabase.js', () => ({
  supabase: { auth: { getUser: vi.fn() } },
  supabaseAsUser: vi.fn(),
}));

import app from '../src/app.js';
import { TRAIL_TIMES_LIMIT } from '../src/config/leaderboard.config.js';
import { supabase, supabaseAsUser } from '../src/config/supabase.js';

const TRAIL_ID = '7d3c0b8e-2f7a-4c1e-9a55-0b6f1c2d3e4f';
const TIMES_URL = `/api/trails/${TRAIL_ID}/times`;
const rpc = vi.fn();

function sendGet(url) {
  return request(app).get(url).set('Authorization', 'Bearer access-123');
}

beforeEach(() => {
  vi.clearAllMocks();
  supabase.auth.getUser.mockResolvedValue({
    data: { user: { id: 'user-1', email: 'mario@esempio.it' } },
    error: null,
  });
  supabaseAsUser.mockReturnValue({ rpc });
});

describe('GET /api/trails/:id/times', () => {
  it('returns the times of the trail, fastest first, with estimated times unranked (200)', async () => {
    rpc.mockResolvedValue({
      data: [{
        times: [
          {
            rank: 1,
            username: 'alba_trek',
            display_name: 'Alba',
            level: 5,
            duration_sec: 9660,
            is_estimated: false,
            from_gpx: true,
            completed_at: '2026-11-10T10:00:00Z',
            is_mine: false,
          },
          {
            rank: null,
            username: 'mario_rossi',
            display_name: null,
            level: 2,
            duration_sec: 12600,
            is_estimated: true,
            from_gpx: false,
            completed_at: '2026-11-12T09:00:00Z',
            is_mine: true,
          },
        ],
      }],
      error: null,
    });

    const res = await sendGet(`${TIMES_URL}?limit=10`);

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(supabaseAsUser).toHaveBeenCalledWith('access-123');
    expect(rpc).toHaveBeenCalledWith('get_trail_times', { p_trail_id: TRAIL_ID, p_limit: 10 });
    expect(res.body).toEqual({
      trailId: TRAIL_ID,
      times: [
        {
          rank: 1,
          username: 'alba_trek',
          displayName: 'Alba',
          level: 5,
          durationSec: 9660,
          isEstimated: false,
          fromGpx: true,
          completedAt: '2026-11-10T10:00:00Z',
          isMine: false,
        },
        {
          rank: null,
          username: 'mario_rossi',
          displayName: null,
          level: 2,
          durationSec: 12600,
          isEstimated: true,
          fromGpx: false,
          completedAt: '2026-11-12T09:00:00Z',
          isMine: true,
        },
      ],
    });
  });

  it('uses the default limit and answers an empty list when nobody has a time yet', async () => {
    rpc.mockResolvedValue({ data: [{ times: [] }], error: null });

    const res = await sendGet(TIMES_URL);

    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('get_trail_times', { p_trail_id: TRAIL_ID, p_limit: TRAIL_TIMES_LIMIT.default });
    expect(res.body).toEqual({ trailId: TRAIL_ID, times: [] });
  });

  it('answers 404 when the trail does not exist', async () => {
    rpc.mockResolvedValue({ data: [], error: null });

    const res = await sendGet(TIMES_URL);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Trail not found' });
  });

  it('rejects an invalid trail id or limit without calling the database (400)', async () => {
    const badId = await sendGet('/api/trails/not-a-uuid/times');
    const badLimit = await sendGet(`${TIMES_URL}?limit=${TRAIL_TIMES_LIMIT.max + 1}`);

    expect(badId.status).toBe(400);
    expect(badLimit.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('requires login (401)', async () => {
    const res = await request(app).get(TIMES_URL);

    expect(res.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('forwards database errors to the error handler (500)', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });

    const res = await sendGet(TIMES_URL);

    expect(res.status).toBe(500);
  });
});
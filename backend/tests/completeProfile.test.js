import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';

vi.mock('../src/config/supabase.js', () => ({
  supabase: { auth: { getUser: vi.fn() } },
  supabaseAsUser: vi.fn(),
}));

import app from '../src/app.js';
import { supabase, supabaseAsUser } from '../src/config/supabase.js';

// A user who signed up with Google: no username or birth date in the metadata yet
const GOOGLE_USER = {
  id: 'abc-123',
  email: 'mario.rossi@gmail.com',
  created_at: '2026-12-05T18:00:00Z',
  user_metadata: { full_name: 'Mario Rossi', avatar_url: 'https://example.com/a.png' },
};
const VALID = { username: 'mario_r', birthDate: '1999-03-03' };

// Simulated call: supabaseAsUser(token).rpc(name, params)
const rpc = vi.fn();
let fetchSpy;

const status = () =>
  request(app).get('/api/auth/profile-status').set('Authorization', 'Bearer access-123');
const complete = (body) =>
  request(app).post('/api/auth/complete-profile').set('Authorization', 'Bearer access-123').send(body);

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5));
  supabase.auth.getUser.mockResolvedValue({ data: { user: GOOGLE_USER }, error: null });
  supabaseAsUser.mockReturnValue({ rpc });
  // The update of the user metadata in Supabase Auth
  fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }));
});

afterEach(() => {
  vi.useRealTimers();
  fetchSpy.mockRestore();
});

describe('GET /api/auth/profile-status', () => {
  it('answers complete: false for a new Google user', async () => {
    rpc.mockResolvedValue({ data: false, error: null });

    const res = await status();

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ complete: false });
    // The question is asked with the user's token: the database answers for them only
    expect(supabaseAsUser).toHaveBeenCalledWith('access-123');
    expect(rpc).toHaveBeenCalledWith('profile_is_complete');
  });

  it('answers complete: true when the profile has a birth date', async () => {
    rpc.mockResolvedValue({ data: true, error: null });

    const res = await status();

    expect(res.body).toEqual({ complete: true });
  });

  it('answers 401 without a token', async () => {
    const res = await request(app).get('/api/auth/profile-status');

    expect(res.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('answers 500 for an unexpected database error', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied' } });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await status();

    expect(res.status).toBe(500);
    consoleError.mockRestore();
  });
});

describe('POST /api/auth/complete-profile', () => {
  it('completes the profile and returns the user with username and birth date', async () => {
    rpc.mockResolvedValue({ data: true, error: null });

    const res = await complete(VALID);

    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('complete_profile', {
      new_username: 'mario_r',
      new_birth_date: '1999-03-03',
    });
    expect(res.body.user).toEqual({
      id: 'abc-123',
      email: 'mario.rossi@gmail.com',
      username: 'mario_r',
      displayName: 'Mario Rossi',
      birthDate: '1999-03-03',
      createdAt: '2026-12-05T18:00:00Z',
    });
  });

  it('copies username and birth date into the Supabase Auth metadata, with the user token', async () => {
    rpc.mockResolvedValue({ data: true, error: null });

    await complete(VALID);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, options] = fetchSpy.mock.calls[0];
    expect(url).toBe(`${process.env.SUPABASE_URL}/auth/v1/user`);
    expect(options.method).toBe('PUT');
    expect(options.headers.Authorization).toBe('Bearer access-123');
    expect(JSON.parse(options.body)).toEqual({ data: { username: 'mario_r', birth_date: '1999-03-03' } });
  });

  it('still answers 200 if only the metadata update fails', async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    fetchSpy.mockResolvedValue(new Response('{}', { status: 500 }));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await complete(VALID);

    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe('mario_r');
    consoleError.mockRestore();
  });

  it('answers 409 if the username is already used', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '23505', message: 'duplicate key value' } });

    const res = await complete(VALID);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'Username already in use' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('answers 409 if the profile was already completed (the birth date cannot change)', async () => {
    rpc.mockResolvedValue({ data: false, error: null });

    const res = await complete(VALID);

    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: 'Profile already completed' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it.each([
    [{ ...VALID, username: '' }, 'The username is required'],
    [{ ...VALID, username: 'mario.rossi' }, 'The username must be 3–30 characters long: letters, numbers, or underscores'],
    [{ ...VALID, birthDate: undefined }, 'The birth date is required'],
    [{ ...VALID, birthDate: '2015-01-01' }, 'You must be at least 14 years old to sign up'],
  ])('answers 400 with the same rules as the sign-up form (%#)', async (body, message) => {
    const res = await complete(body);

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: message });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('answers 401 without a token', async () => {
    const res = await request(app).post('/api/auth/complete-profile').send(VALID);

    expect(res.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });
});

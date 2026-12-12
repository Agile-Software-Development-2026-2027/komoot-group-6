import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TRAIL_TIMES_SIZE } from '../../config/leaderboard.config.js';
import { getTrailTimes } from '../../services/trailsService.js';
import TrailTimes from './TrailTimes.jsx';

vi.mock('../../services/trailsService.js', () => ({ getTrailTimes: vi.fn() }));

const auth = { authFetch: vi.fn() };
vi.mock('../../context/useAuth.js', () => ({ useAuth: () => auth }));

const TRAIL_ID = 'trail-1';

// One entry of GET /api/trails/:id/times
function time(rank, username, durationSec, extra = {}) {
  return {
    rank,
    username,
    displayName: null,
    level: 3,
    durationSec,
    isEstimated: false,
    fromGpx: true,
    completedAt: '2026-11-10T10:00:00Z',
    isMine: false,
    ...extra,
  };
}

const TIMES = [
  time(1, 'alba_trek', 9660),
  time(2, 'marco.m', 10680),
  time(3, 'luca_v', 11100, { fromGpx: false }),
  time(4, 'me', 11520, { isMine: true }),
  time(null, 'sara.p', 12600, { isEstimated: true, fromGpx: false }),
];

function renderTimes() {
  return render(
    <MemoryRouter>
      <TrailTimes trailId={TRAIL_ID} />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  getTrailTimes.mockResolvedValue(TIMES);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('TrailTimes', () => {
  it('puts the 3 fastest on the podium, in rank order for screen readers', async () => {
    renderTimes();

    const podium = await screen.findByRole('list', { name: 'Podium' });
    const places = within(podium).getAllByRole('listitem');

    expect(getTrailTimes).toHaveBeenCalledWith(auth.authFetch, TRAIL_ID);
    // Text of each place: rank, initials of the avatar, name, time
    expect(places.map((place) => place.textContent)).toEqual([
      'Rank 1ATalba_trek2:41:00',
      'Rank 2MMmarco.m2:58:00',
      'Rank 3LVluca_v3:05:00',
    ]);
    expect(within(places[0]).getByRole('link', { name: 'alba_trek' }).getAttribute('href')).toBe('/users/alba_trek');
    expect(places[0].querySelector('time').getAttribute('datetime')).toBe('PT2H41M0S');
  });

  it('lists the others under the podium: the user highlighted, estimated times without a rank', async () => {
    renderTimes();

    const rows = within(await screen.findByRole('list', { name: 'Other times' })).getAllByRole('listitem');

    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toBe('Rank 4MEmeYouGPX3:12:00');
    expect(rows[1].textContent).toBe('–SPsara.pEstimated3:30:00');
    // The user is in the list: no note about private profiles
    expect(screen.queryByText(/Only public profiles are listed/)).toBeNull();
  });

  it('shows the user\'s own time after a gap when it is further down the ranking', async () => {
    const top = Array.from({ length: TRAIL_TIMES_SIZE }, (_, i) => time(i + 1, `hiker${i + 1}`, 9000 + i * 60));
    getTrailTimes.mockResolvedValue([...top, time(25, 'me', 14000, { isMine: true })]);
    renderTimes();

    const rows = within(await screen.findByRole('list', { name: 'Other times' })).getAllByRole('listitem');

    expect(rows.at(-1).textContent).toContain('Rank 25');
    expect(rows.at(-1).className).toMatch(/afterGap/);
    expect(rows.at(-2).className).not.toMatch(/afterGap/);
  });

  it('explains who is listed when the user is not', async () => {
    getTrailTimes.mockResolvedValue(TIMES.filter((entry) => !entry.isMine));
    renderTimes();

    expect(await screen.findByText('Only public profiles are listed. Complete this trail to add your time.')).toBeTruthy();
  });

  it('invites to set the first time when nobody has one', async () => {
    getTrailTimes.mockResolvedValue([]);
    renderTimes();

    expect(await screen.findByText('No times yet. Complete this trail to set the first one.')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('shows an error with a button that loads the times again', async () => {
    getTrailTimes.mockRejectedValueOnce(new Error('offline'));
    renderTimes();

    expect((await screen.findByRole('alert')).textContent).toBe('Could not load the times.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('list', { name: 'Podium' })).toBeTruthy();
    expect(getTrailTimes).toHaveBeenCalledTimes(2);
  });
});
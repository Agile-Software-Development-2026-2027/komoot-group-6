import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import LeaderboardDialog from './LeaderboardDialog.jsx';
import styles from './LeaderboardDialog.module.css';
import { LEADERBOARD_SIZE } from '../../config/leaderboard.config.js';
import { getLeaderboard } from '../../services/profileService.js';

// jsdom does not implement the native modal methods.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
}

// The same authFetch at every render, as in the real AuthProvider
const authFetch = vi.fn();
vi.mock('../../context/useAuth.js', () => ({ useAuth: () => ({ authFetch }) }));
vi.mock('../../services/profileService.js', () => ({ getLeaderboard: vi.fn() }));
vi.mock('react-router-dom', () => ({
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>,
}));

const ELENA = {
  rank: 1,
  username: 'elena_b',
  displayName: 'Elena',
  level: 5,
  totalPoints: 450,
  completedTrails: 8,
  isMine: false,
};
const LUCA = {
  rank: 2,
  username: 'luca_v',
  displayName: null,
  level: 1,
  totalPoints: 35,
  completedTrails: 1,
  isMine: true,
};

// An entry with the fields of the API
function hiker(rank, totalPoints, fields = {}) {
  return {
    rank,
    username: `hiker${rank}`,
    displayName: `Hiker ${rank}`,
    level: 1,
    totalPoints,
    completedTrails: 2,
    isMine: false,
    ...fields,
  };
}

function rows() {
  return within(screen.getByRole('list', { name: 'Leaderboard' })).getAllByRole('listitem');
}

// What a screen reader reads: the text without the aria-hidden parts
function spokenText(element) {
  const copy = element.cloneNode(true);
  copy.querySelectorAll('[aria-hidden="true"]').forEach((node) => node.remove());
  return copy.textContent;
}

// Width of the points bar of a row: the only inline style of the row
function barWidth(row) {
  return row.querySelector('[style]').style.width;
}

async function renderLeaderboard(entries) {
  getLeaderboard.mockResolvedValue(entries);
  render(<LeaderboardDialog onClose={() => {}} />);
  await screen.findByRole('list', { name: 'Leaderboard' });
  return rows();
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('shows rank, name, level, points and trails of each public profile', async () => {
  getLeaderboard.mockResolvedValue([ELENA, LUCA]);

  render(<LeaderboardDialog onClose={() => {}} />);

  await screen.findByRole('list', { name: 'Leaderboard' });
  const [first, second] = rows();
  expect(first.textContent).toContain('Rank 1');
  expect(within(first).getByText('Elena')).toBeTruthy();
  // The name opens the public profile page
  expect(within(first).getByRole('link', { name: 'Elena' }).getAttribute('href')).toBe('/users/elena_b');
  expect(spokenText(within(first).getByText('Level').parentElement)).toBe('Level 5');
  expect(within(first).getByText('450')).toBeTruthy();
  expect(within(first).getByText('8 trails')).toBeTruthy();
  expect(within(first).queryByText('You')).toBeNull();
  // Without a display name the username is shown, and "trail" is singular
  expect(within(second).getByText('luca_v')).toBeTruthy();
  expect(within(second).getByText('1 trail')).toBeTruthy();
  expect(within(second).getByText('You')).toBeTruthy();
  expect(getLeaderboard).toHaveBeenCalledWith(authFetch);
});

it('keeps the rank order in the DOM: the podium for ranks 1-3, then compact rows', async () => {
  const items = await renderLeaderboard([1, 2, 3, 4, 5].map((rank) => hiker(rank, 600 - rank * 100)));

  expect(items.map((item) => item.textContent.match(/Rank (\d+)/)[1])).toEqual(['1', '2', '3', '4', '5']);
  // Only the rows show the @username and the points bar
  expect(within(items[2]).queryByText('@hiker3')).toBeNull();
  expect(items[2].querySelector('[style]')).toBeNull();
  expect(within(items[3]).getByText('@hiker4')).toBeTruthy();
  expect(within(items[3]).getByRole('link', { name: 'Hiker 4' }).getAttribute('href')).toBe('/users/hiker4');
  expect(barWidth(items[3])).toBe('40%');
});

it('shows the username when the display name is blank, on the podium and in the rows', async () => {
  const items = await renderLeaderboard([
    hiker(1, 500, { displayName: '   ' }),
    hiker(2, 400),
    hiker(3, 300),
    hiker(4, 200, { displayName: ' ' }),
  ]);

  expect(within(items[0]).getByRole('link').textContent).toBe('hiker1');
  expect(within(items[3]).getByRole('link').textContent).toBe('hiker4');
});

it('gives each user the same avatar color every time, even with the same initials', async () => {
  // "Giulia N." and "GN" both show "GN": the username picks the color
  const items = await renderLeaderboard([
    hiker(1, 900),
    hiker(2, 800),
    hiker(3, 700),
    hiker(4, 600, { username: 'giulia_n', displayName: 'Giulia N.' }),
    hiker(5, 500, { username: 'gn_hikes', displayName: 'GN' }),
  ]);

  const [giulia, gn] = [items[3], items[4]].map((item) => item.querySelector('.avatar'));
  expect(giulia.textContent).toBe(gn.textContent);
  expect(giulia.classList.contains(styles.tone2)).toBe(true);
  expect(gn.classList.contains(styles.tone4)).toBe(true);
});

it.each([
  { mine: 2, place: 'podium column' },
  { mine: 5, place: 'row' },
])('highlights the $place of the user', async ({ mine }) => {
  const ranks = [1, 2, 3, 4, 5];
  const items = await renderLeaderboard(ranks.map((rank) => hiker(rank, 600 - rank * 100, { isMine: rank === mine })));

  expect(items.map((item) => item.classList.contains(styles.mine))).toEqual(ranks.map((rank) => rank === mine));
});

it('reads the level chip as "Level N", the short "Lvl" is only on screen', async () => {
  const items = await renderLeaderboard([1, 2, 3, 4].map((rank) => hiker(rank, 100, { level: 5 - rank })));

  const chip = within(items[3]).getByText('Level').parentElement;
  expect(spokenText(chip)).toBe('Level 1');
  expect(within(chip).getByText('Lvl').getAttribute('aria-hidden')).toBe('true');
});

it('draws the points bar against the most points in the list, not against #1', async () => {
  // Ordered by level first: saved levels can be stale, so #4 has the most points
  const items = await renderLeaderboard([
    hiker(1, 400, { level: 5 }),
    hiker(2, 300, { level: 5 }),
    hiker(3, 300, { level: 4 }),
    hiker(4, 800, { level: 3 }),
    hiker(5, 200, { level: 3 }),
    hiker(6, 0, { level: 0 }),
  ]);

  expect(barWidth(items[3])).toBe('100%');
  expect(barWidth(items[4])).toBe('25%');
  expect(barWidth(items[5])).toBe('0%');
});

it.each([
  { above: 492, text: '173 pts to catch #4' },
  { above: 320, text: '1 pt to catch #4' },
  { above: 319, text: 'Tied with #4' },
])('tells the user how far the entry above is: "$text"', async ({ above, text }) => {
  const items = await renderLeaderboard([
    hiker(1, 1045),
    hiker(2, 633),
    hiker(3, 544),
    hiker(4, above),
    hiker(5, 319, { isMine: true }),
  ]);

  expect(within(items[4]).getByText(text)).toBeTruthy();
  expect(within(items[3]).queryByText(/to catch|Tied with/)).toBeNull();
});

it('shows no chase line when the user already has more points than the entry above', async () => {
  // Saved levels can be stale: #4 has a higher level but fewer points
  const items = await renderLeaderboard([
    hiker(1, 1045, { level: 5 }),
    hiker(2, 633, { level: 5 }),
    hiker(3, 544, { level: 4 }),
    hiker(4, 492, { level: 4 }),
    hiker(5, 600, { level: 3, isMine: true }),
  ]);

  expect(within(items[4]).getByText('You')).toBeTruthy();
  expect(screen.queryByText(/to catch|Tied with/)).toBeNull();
});

it('shows no chase line on the podium', async () => {
  const items = await renderLeaderboard([hiker(1, 1045), hiker(2, 633, { isMine: true }), hiker(3, 544), hiker(4, 492)]);

  expect(within(items[1]).getByText('You')).toBeTruthy();
  expect(screen.queryByText(/to catch|Tied with/)).toBeNull();
});

it('explains that only public profiles are ranked when the user is not in the list', async () => {
  getLeaderboard.mockResolvedValue([ELENA]);

  render(<LeaderboardDialog onClose={() => {}} />);

  expect((await screen.findByText(/only public profiles are ranked/)).textContent).toContain(`top ${LEADERBOARD_SIZE}`);
  // The profile page has the switch that makes the profile public
  expect(screen.getByRole('link', { name: 'Open my profile' }).getAttribute('href')).toBe('/profile');
});

it('does not show the explanation when the user is in the list', async () => {
  getLeaderboard.mockResolvedValue([ELENA, LUCA]);

  render(<LeaderboardDialog onClose={() => {}} />);

  await screen.findByRole('list', { name: 'Leaderboard' });
  expect(screen.queryByText(/only public profiles are ranked/)).toBeNull();
  expect(screen.queryByRole('link', { name: 'Open my profile' })).toBeNull();
});

it('shows a message when there are no public profiles', async () => {
  getLeaderboard.mockResolvedValue([]);

  render(<LeaderboardDialog onClose={() => {}} />);

  expect(await screen.findByText('No public profiles yet.')).toBeTruthy();
  expect(screen.queryByRole('list', { name: 'Leaderboard' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Open my profile' }).getAttribute('href')).toBe('/profile');
  // The footer is only for a list the user is missing from
  expect(screen.queryByText(/only public profiles are ranked/)).toBeNull();
});

it('announces the loading while the leaderboard is requested', () => {
  getLeaderboard.mockReturnValueOnce(new Promise(() => {}));

  render(<LeaderboardDialog onClose={() => {}} />);

  expect(screen.getByRole('status').textContent).toBe('Loading the leaderboard…');
  expect(screen.queryByRole('list', { name: 'Leaderboard' })).toBeNull();
});

it('shows an error and loads the leaderboard again with Try again', async () => {
  getLeaderboard.mockRejectedValueOnce(new Error('Network error')).mockResolvedValueOnce([ELENA]);

  render(<LeaderboardDialog onClose={() => {}} />);

  expect((await screen.findByRole('alert')).textContent).toContain('Could not load the leaderboard');
  expect(screen.getByText('Please try again in a moment.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Elena')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(getLeaderboard).toHaveBeenCalledTimes(2);
});

it('closes with the close button', async () => {
  getLeaderboard.mockResolvedValue([ELENA]);
  const onClose = vi.fn();

  render(<LeaderboardDialog onClose={onClose} />);
  await screen.findByText('Elena');
  fireEvent.click(screen.getByRole('button', { name: 'Close leaderboard' }));

  expect(onClose).toHaveBeenCalledTimes(1);
});

it('closes with Escape', async () => {
  getLeaderboard.mockResolvedValue([ELENA]);
  const onClose = vi.fn();

  render(<LeaderboardDialog onClose={onClose} />);
  await screen.findByText('Elena');
  fireEvent.keyDown(screen.getByRole('dialog', { name: 'Leaderboard' }), { key: 'Escape' });

  expect(onClose).toHaveBeenCalledTimes(1);
});
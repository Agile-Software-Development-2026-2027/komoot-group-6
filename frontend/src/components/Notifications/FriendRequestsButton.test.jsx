import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { FRIEND_REQUESTS_POLL_MS } from '../../config/notifications.config.js';
import FriendRequestsButton from './FriendRequestsButton.jsx';

// jsdom does not implement the native modal methods.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
}

const authFetch = vi.fn();
vi.mock('../../context/useAuth.js', () => ({ useAuth: () => ({ authFetch }) }));
vi.mock('react-router-dom', () => ({
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>,
}));

const FROM_MARIO = {
  id: 'f-1',
  requester_id: 'u-mario',
  addressee_id: 'u-me',
  status: 'pending',
  created_at: '2026-11-28T10:00:00Z',
  requester: { username: 'mario', display_name: 'Mario Rossi' },
};
const FROM_ELENA = {
  ...FROM_MARIO,
  id: 'f-2',
  requester_id: 'u-elena',
  requester: { username: 'elena_b', display_name: null },
};

// The page keeps the open/closed state: here a small wrapper does it
function Toolbar() {
  const [open, setOpen] = useState(false);
  return (
    <FriendRequestsButton
      isOpen={open}
      onToggle={() => setOpen((value) => !value)}
      onClose={() => setOpen(false)}
    />
  );
}

// Answers of the backend, by path
function backend({ incoming = [], fail = false } = {}) {
  authFetch.mockImplementation(async (path) => {
    if (path === '/friends/requests') {
      if (fail) throw new Error('Network error');
      return { incoming, outgoing: [] };
    }
    return {}; // accept / decline
  });
}

beforeEach(() => {
  backend();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

it('shows how many requests arrived on the bell', async () => {
  backend({ incoming: [FROM_MARIO, FROM_ELENA] });
  render(<Toolbar />);

  const bell = await screen.findByRole('button', { name: 'Notifications: 2 new' });
  expect(within(bell).getByText('2')).toBeTruthy();
  expect(authFetch).toHaveBeenCalledWith('/friends/requests');
});

it('shows no badge when there are no requests', async () => {
  render(<Toolbar />);

  const bell = await screen.findByRole('button', { name: 'Notifications' });
  await act(async () => {});
  expect(bell.textContent).toBe('');
});

it('shows 9+ when there are more than 9 requests', async () => {
  const many = Array.from({ length: 12 }, (_, i) => ({ ...FROM_MARIO, id: `f-${i}` }));
  backend({ incoming: many });
  render(<Toolbar />);

  const bell = await screen.findByRole('button', { name: 'Notifications: 12 new' });
  expect(within(bell).getByText('9+')).toBeTruthy();
});

it('opens the list with the name of who sent each request', async () => {
  backend({ incoming: [FROM_MARIO, FROM_ELENA] });
  render(<Toolbar />);

  fireEvent.click(await screen.findByRole('button', { name: 'Notifications: 2 new' }));

  const list = screen.getByRole('list', { name: 'Friend requests' });
  const [mario, elena] = within(list).getAllByRole('listitem');
  expect(within(mario).getByRole('link', { name: 'Mario Rossi' }).getAttribute('href')).toBe('/users/mario');
  expect(within(mario).getByText(/wants to be your friend/)).toBeTruthy();
  // Without a display name the username is shown
  expect(within(elena).getByRole('link', { name: 'elena_b' })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Close notifications' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('accepts a request: it leaves the list and the badge goes down', async () => {
  backend({ incoming: [FROM_MARIO, FROM_ELENA] });
  render(<Toolbar />);
  fireEvent.click(await screen.findByRole('button', { name: 'Notifications: 2 new' }));

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Accept the request from Mario Rossi' }));
  });

  expect(authFetch).toHaveBeenCalledWith('/friends/f-1/accept', { method: 'PATCH' });
  expect(screen.getByRole('status').textContent).toBe('You and Mario Rossi are now friends.');
  expect(screen.queryByText('Mario Rossi')).toBeNull();
  expect(screen.getByRole('button', { name: 'Notifications: 1 new' })).toBeTruthy();
});

it('declines a request', async () => {
  backend({ incoming: [FROM_MARIO] });
  render(<Toolbar />);
  fireEvent.click(await screen.findByRole('button', { name: 'Notifications: 1 new' }));

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Decline the request from Mario Rossi' }));
  });

  expect(authFetch).toHaveBeenCalledWith('/friends/f-1/decline', { method: 'PATCH' });
  expect(screen.getByText('Request from Mario Rossi declined.')).toBeTruthy();
  expect(screen.getByText('No new friend requests.')).toBeTruthy();
});

it('shows the error if the answer fails, and loads the list again', async () => {
  backend({ incoming: [FROM_MARIO] });
  authFetch.mockImplementation(async (path) => {
    if (path === '/friends/requests') return { incoming: [FROM_MARIO], outgoing: [] };
    throw new Error('Pending friend request not found');
  });
  render(<Toolbar />);
  fireEvent.click(await screen.findByRole('button', { name: 'Notifications: 1 new' }));

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Accept the request from Mario Rossi' }));
  });

  expect(screen.getByRole('alert').textContent).toBe('Pending friend request not found');
  // First load + reload after the error
  expect(authFetch.mock.calls.filter(([path]) => path === '/friends/requests')).toHaveLength(2);
});

it('checks again after a while and shows the new requests', async () => {
  vi.useFakeTimers();
  backend({ incoming: [] });
  render(<Toolbar />);
  await act(async () => {});
  expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy();

  // A new request arrives on the backend
  backend({ incoming: [FROM_MARIO] });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(FRIEND_REQUESTS_POLL_MS);
  });

  expect(screen.getByRole('button', { name: 'Notifications: 1 new' })).toBeTruthy();
});

it('offers to try again when the requests cannot be loaded', async () => {
  backend({ fail: true });
  render(<Toolbar />);
  await act(async () => {});
  fireEvent.click(screen.getByRole('button', { name: 'Notifications' }));

  expect(screen.getByRole('alert').textContent).toBe('Could not load your notifications.');

  backend({ incoming: [FROM_MARIO] });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  });

  expect(screen.getByText('Mario Rossi')).toBeTruthy();
});

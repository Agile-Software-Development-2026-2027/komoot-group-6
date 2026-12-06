import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import RequireCompleteProfile from './RequireCompleteProfile.jsx';
import { getProfileStatus } from '../services/authService.js';

const authFetch = vi.fn();
vi.mock('../context/useAuth.js', () => ({ useAuth: () => ({ authFetch }) }));
vi.mock('../services/authService.js', () => ({ getProfileStatus: vi.fn() }));

// Shows where the user was sent, and from which page
function CompletePage() {
  const location = useLocation();
  return <p>Complete page (from {location.state?.from?.pathname})</p>;
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/complete-profile" element={<CompletePage />} />
        <Route element={<RequireCompleteProfile />}>
          <Route path="/profile" element={<p>Profile page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  getProfileStatus.mockResolvedValue({ complete: true });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('shows the page when the profile is complete', async () => {
  renderAt('/profile');

  expect(screen.getByRole('status').textContent).toBe('Loading...');
  expect(await screen.findByText('Profile page')).toBeTruthy();
  expect(getProfileStatus).toHaveBeenCalledWith(authFetch);
});

it('sends a user with an incomplete profile to /complete-profile, remembering the page', async () => {
  getProfileStatus.mockResolvedValue({ complete: false });
  renderAt('/profile');

  expect(await screen.findByText('Complete page (from /profile)')).toBeTruthy();
  expect(screen.queryByText('Profile page')).toBeNull();
});

it('offers to try again if the check fails', async () => {
  getProfileStatus.mockRejectedValueOnce(new Error('Cannot reach the server'));
  renderAt('/profile');

  expect((await screen.findByRole('alert')).textContent).toBe('Could not check your profile. Please try again.');
  expect(screen.queryByText('Profile page')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

  expect(await screen.findByText('Profile page')).toBeTruthy();
  expect(getProfileStatus).toHaveBeenCalledTimes(2);
});

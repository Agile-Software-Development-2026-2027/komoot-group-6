import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CompleteProfilePage from './CompleteProfilePage.jsx';
import { completeProfile, getProfileStatus } from '../services/authService.js';
import { ApiError } from '../services/api.js';

// A user who signed up with Google: no username of their choice, no birth date
const auth = {
  user: { id: 'abc-123', email: 'mario.rossi@gmail.com', displayName: 'Mario Rossi', username: null },
  authFetch: vi.fn(),
  updateUser: vi.fn(),
};
vi.mock('../context/useAuth.js', () => ({ useAuth: () => auth }));
vi.mock('../components/LogoutButton.jsx', () => ({ default: () => <button type="button">Log out</button> }));
vi.mock('../services/authService.js', () => ({ getProfileStatus: vi.fn(), completeProfile: vi.fn() }));

const COMPLETED_USER = { ...auth.user, username: 'mario_r', birthDate: '1999-03-03' };

// The page, plus the pages it can send the user to
function renderPage(from) {
  const state = from ? { from: { pathname: from } } : undefined;
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/complete-profile', state }]}>
      <Routes>
        <Route path="/complete-profile" element={<CompleteProfilePage />} />
        <Route path="/" element={<p>Home page</p>} />
        <Route path="/profile" element={<p>Profile page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

// Fills in the form and sends it
async function submit({ username = 'mario_r', birthDate = '1999-03-03' } = {}) {
  fireEvent.change(await screen.findByLabelText('Username'), { target: { value: username } });
  fireEvent.change(screen.getByLabelText('Date of birth'), { target: { value: birthDate } });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 5));
  getProfileStatus.mockResolvedValue({ complete: false });
  completeProfile.mockResolvedValue({ user: COMPLETED_USER });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

it('asks for username and birth date, greeting the user by name', async () => {
  renderPage();

  expect(await screen.findByRole('heading', { name: 'Complete your profile' })).toBeTruthy();
  expect(screen.getByText(/Welcome, Mario Rossi!/)).toBeTruthy();
  expect(screen.getByLabelText('Username').value).toBe('');
  expect(screen.getByLabelText('Date of birth').getAttribute('max')).toBe('2012-12-05');
  expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy();
});

it('saves the profile, updates the user and goes to the page the user wanted', async () => {
  renderPage('/profile');

  await submit();

  expect(await screen.findByText('Profile page')).toBeTruthy();
  expect(completeProfile).toHaveBeenCalledWith(auth.authFetch, { username: 'mario_r', birthDate: '1999-03-03' });
  expect(auth.updateUser).toHaveBeenCalledWith(COMPLETED_USER);
});

it('goes to the Home when there is no page to go back to', async () => {
  renderPage();

  await submit();

  expect(await screen.findByText('Home page')).toBeTruthy();
});

it('shows the errors of the form without calling the backend', async () => {
  renderPage();

  await submit({ username: 'mario.rossi', birthDate: '2015-01-01' });

  // The messages under the fields (the tooltips have their own ids: *-info)
  expect(document.getElementById('username-message').textContent).toBe(
    '3-30 characters: letters, numbers or underscore'
  );
  expect(document.getElementById('birthDate-message').textContent).toBe(
    'You must be at least 14 years old to sign up'
  );
  expect(completeProfile).not.toHaveBeenCalled();
});

it('shows the error of the backend, e.g. a username already in use', async () => {
  completeProfile.mockRejectedValue(new ApiError('Username already in use', 409));
  renderPage();

  await submit();

  expect((await screen.findByRole('alert')).textContent).toBe('Username already in use');
  expect(screen.getByRole('button', { name: 'Continue' }).disabled).toBe(false);
  expect(auth.updateUser).not.toHaveBeenCalled();
});

it('goes to the site if the profile was completed in the meantime', async () => {
  completeProfile.mockRejectedValue(new ApiError('Profile already completed', 409));
  renderPage();

  await submit();

  expect(await screen.findByText('Home page')).toBeTruthy();
});

it('sends a user whose profile is already complete straight to the site', async () => {
  getProfileStatus.mockResolvedValue({ complete: true });
  renderPage();

  expect(await screen.findByText('Home page')).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Complete your profile' })).toBeNull();
});

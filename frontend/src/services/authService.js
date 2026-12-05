import { apiRequest } from './api.js';

export function registerUser({ email, password, username, displayName, birthDate }) {
  return apiRequest('/auth/register', {
    method: 'POST',
    body: {
      email: email.trim(),
      password,
      username: username.trim(),
      displayName: displayName.trim() || undefined,
      birthDate,
    },
  });
}


// Google sign-up: is the profile of the logged-in user complete? → { complete: true | false }
export function getProfileStatus(authFetch) {
  return authFetch('/auth/profile-status');
}

// Google sign-up: saves username and birth date → { user } with the new values
export function completeProfile(authFetch, { username, birthDate }) {
  return authFetch('/auth/complete-profile', {
    method: 'POST',
    body: { username: username.trim(), birthDate },
  });
}

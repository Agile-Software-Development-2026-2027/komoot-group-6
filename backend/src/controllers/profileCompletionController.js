import { supabaseAsUser } from '../config/supabase.js';
import { toPublicUser } from './loginController.js';

// Error codes sent by PostgreSQL
const UNIQUE_VIOLATION = '23505';   // the username is already used by someone else
const INVALID_VALUE = '22023';      // complete_profile refused the username or the birth date

// Copies username and birth date into the user metadata of Supabase Auth too:
// GET /api/auth/me and the login read the user from there (toPublicUser).
// It is a call to the Supabase Auth API made with the user's own token.
async function saveInUserMetadata(token, metadata) {
  const response = await fetch(`${process.env.SUPABASE_URL}/auth/v1/user`, {
    method: 'PUT',
    headers: {
      apikey: process.env.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ data: metadata }),
  });
  if (!response.ok) {
    throw new Error(`Supabase Auth answered ${response.status}`);
  }
}

// GET /api/auth/profile-status → { complete: true | false }
// A profile is complete when it has a birth date. Users who sign up with Google
// do not have one yet: the frontend sends them to the "Complete your profile" page.
export async function getProfileStatus(req, res) {
  const { data, error } = await supabaseAsUser(req.token).rpc('profile_is_complete');

  // Unexpected error: errorHandler takes care of it (500)
  if (error) throw error;

  return res.json({ complete: data === true });
}

// POST /api/auth/complete-profile { username, birthDate }
// The body has already been checked by validateCompleteProfile.
// The database sets the values only if the profile is not complete yet:
// once completed, the birth date cannot be changed.
export async function completeProfile(req, res) {
  const { username, birthDate } = req.body;

  const { data: completed, error } = await supabaseAsUser(req.token).rpc('complete_profile', {
    new_username: username,
    new_birth_date: birthDate,
  });

  if (error) {
    if (error.code === UNIQUE_VIOLATION) {
      return res.status(409).json({ error: 'Username already in use' });
    }
    if (error.code === INVALID_VALUE) {
      return res.status(400).json({ error: error.message });
    }
    throw error;
  }

  if (!completed) {
    return res.status(409).json({ error: 'Profile already completed' });
  }

  const metadata = { username, birth_date: birthDate };
  try {
    await saveInUserMetadata(req.token, metadata);
  } catch (metadataError) {
    // The profile is already complete in the database (the data that counts):
    // the metadata will only show the old values until the next update.
    console.error('Could not update the user metadata:', metadataError.message);
  }

  // The user with the new values, in the same shape as the login and /me
  const user = toPublicUser({
    ...req.user,
    user_metadata: { ...req.user.user_metadata, ...metadata },
  });
  return res.json({ user });
}

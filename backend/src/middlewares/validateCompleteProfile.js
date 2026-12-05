import { birthDateError, usernameError } from './validateRegister.js';

// Checks the body of POST /api/auth/complete-profile: { username, birthDate }.
// The rules are the same as the sign-up form (they come from validateRegister.js),
// so a user who signs up with Google follows them too.
export function validateCompleteProfile(req, res, next) {
  const { username, birthDate } = req.body ?? {};
  const message = usernameError(username) ?? birthDateError(birthDate);

  if (message) {
    return res.status(400).json({ error: message });
  }
  next();
}

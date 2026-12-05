// Checks that the request has both tokens received from Supabase after the Google login.
export function validateGoogleSession(req, res, next) {
  const { access_token: accessToken, refresh_token: refreshToken } = req.body ?? {};

  if (typeof accessToken !== 'string' || !accessToken || typeof refreshToken !== 'string' || !refreshToken) {
    return res.status(400).json({ error: 'Missing Google login tokens' });
  }

  next();
}

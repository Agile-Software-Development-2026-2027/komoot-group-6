const MAX_DURATION_MIN = 2_147_483_647; // PostgreSQL integer limit.

export function validateCompleteTrail(req, res, next) {
  const { trailId, durationMin } = req.body ?? {};

  if (typeof trailId !== 'string' || !trailId.trim()) {
    return res.status(400).json({ error: 'trailId is required' });
  }

  if (durationMin != null
      && (!Number.isInteger(durationMin) || durationMin < 1 || durationMin > MAX_DURATION_MIN)) {
    return res.status(400).json({ error: `durationMin must be an integer between 1 and ${MAX_DURATION_MIN}` });
  }

  next();
}

import { UUID_RE } from './validateTrailQuery.js';

const MAX_DURATION_MIN = 99 * 60 + 59;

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

export function validateCompleteTrailFromGpx(req, res, next) {
  const { trailId, overwrite } = req.body ?? {};

  if (typeof trailId !== 'string' || !UUID_RE.test(trailId.trim())) {
    return res.status(400).json({ error: 'trailId must be a valid UUID' });
  }

  if (overwrite !== undefined && overwrite !== 'true' && overwrite !== 'false' && typeof overwrite !== 'boolean') {
    return res.status(400).json({ error: 'overwrite must be true or false' });
  }

  next();
}

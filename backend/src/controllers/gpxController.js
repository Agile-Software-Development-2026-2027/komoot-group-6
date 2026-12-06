import { DEFAULT_HIKER_LEVEL } from '../config/hikingPace.js';
import { supabaseAsUser } from '../config/supabase.js';
import { isMissingColumn } from '../services/trailsService.js';
import { extractGpxTiming } from '../utils/gpxTiming.js';
import { describeGpxTrail } from '../utils/gpxTrailStats.js';
import { parseGpx, GpxParseError } from '../utils/parseGpx.js';

const STATUS_BY_CODE = {
  INVALID_XML: 400,
  NOT_GPX: 400,
  NO_TRACK: 422,
  INVALID_COORDINATES: 422,
};

const COMPLETION_TIMING_COLUMNS = 'completed_at, duration_min, duration_sec, avg_speed_kmh, duration_is_estimated';

function isMissingDuplicateRpc(error) {
  return error?.code === '42883' || error?.code === 'PGRST202';
}

async function readUserLevel(db, userId) {
  if (!db || !userId) return DEFAULT_HIKER_LEVEL;
  try {
    const { data, error } = await db.from('profiles')
      .select('level')
      .eq('id', userId)
      .maybeSingle();
    if (error || !Number.isInteger(data?.level)) return DEFAULT_HIKER_LEVEL;
    return data.level;
  } catch {
    return DEFAULT_HIKER_LEVEL;
  }
}

async function readPreviousCompletion(db, userId, trailId) {
  if (!db || !userId || !trailId) return null;
  let { data, error } = await db.from('completed_trails')
    .select(COMPLETION_TIMING_COLUMNS)
    .eq('user_id', userId)
    .eq('trail_id', trailId)
    .maybeSingle();
  if (isMissingColumn(error)) {
    const legacy = await db.from('completed_trails')
      .select('completed_at, duration_min')
      .eq('user_id', userId)
      .eq('trail_id', trailId)
      .maybeSingle();
    data = legacy.data;
    error = legacy.error;
  }
  if (error || !data) return null;
  return {
    completedAt: data.completed_at ?? null,
    durationMin: data.duration_min ?? null,
    durationSec: data.duration_sec ?? null,
    avgSpeedKmh: data.avg_speed_kmh ?? null,
    isEstimated: Boolean(data.duration_is_estimated),
  };
}

async function detectDuplicateTrail(db, userId, geometry) {
  if (!db || !geometry) return null;
  const result = await db.rpc('find_duplicate_public_trail', { p_route_geojson: geometry });
  if (!result) return null;
  const { data, error } = result;
  if (error) {
    if (isMissingDuplicateRpc(error)) return null;
    throw error;
  }
  const [match] = data ?? [];
  if (!match?.id) return null;

  const previousCompletion = await readPreviousCompletion(db, userId, match.id);
  return {
    trailId: match.id,
    name: match.name ?? null,
    difficulty: match.difficulty ?? null,
    lengthM: match.length_m ?? null,
    alreadyCompleted: Boolean(previousCompletion),
    previousCompletion,
  };
}

export function readGpx(req, res, next) {
  try {
    req.gpx = parseGpx(req.file.buffer.toString('utf8'));
  } catch (error) {
    if (error instanceof GpxParseError) {
      return res.status(STATUS_BY_CODE[error.code] ?? 400).json({ error: error.message });
    }
    throw error;
  }
  req.gpxTrail = describeGpxTrail(req.gpx);
  if (!req.gpxTrail) {
    return res.status(422).json({ error: 'The GPX needs a route at least 1 metre long.' });
  }
  next();
}

export async function parseGpxFile(req, res) {
  const db = req.token ? supabaseAsUser(req.token) : null;
  const userLevel = await readUserLevel(db, req.user?.id);
  const extracted = extractGpxTiming(req.gpx, userLevel);
  const timing = extracted ? {
    hasTime: extracted.hasTime,
    durationSec: extracted.durationSec,
    durationMin: extracted.durationMin,
    avgSpeedKmh: extracted.avgSpeedKmh,
    isEstimated: extracted.isEstimated,
  } : null;
  const duplicate = await detectDuplicateTrail(db, req.user?.id, req.gpxTrail?.geometry);

  return res.json({
    ...req.gpx,
    analysis: { timing, duplicate },
  });
}

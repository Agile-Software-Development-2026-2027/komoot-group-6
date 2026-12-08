import { DEFAULT_HIKER_LEVEL } from '../config/hikingPace.js';
import { supabaseAsUser } from '../config/supabase.js';
import { UUID_RE } from '../middlewares/validateTrailQuery.js';
import { estimateHikeTime } from '../utils/estimateHikeTime.js';
import { findVisibleProfile, isValidUsername, readTrailRouteGeometry } from './profileController.js';

// Scales cumulative times (LineString: [t...], MultiLineString: [[t...], ...]) so the last one is totalSec.
export function scaleTimes(times, factor) {
  return times.map((t) => (Array.isArray(t) ? scaleTimes(t, factor) : Math.round(t * factor)));
}

// Completion of trailId by the profile owner, or null if it was not completed.
// The own completion is read directly (RLS); someone else's only through the public RPC.
async function readCompletion(db, profile, isMine, trailId) {
  if (isMine) {
    const { data, error } = await db
      .from('completed_trails')
      .select('trail_id, duration_sec, duration_is_estimated')
      .eq('user_id', profile.id)
      .eq('trail_id', trailId)
      .maybeSingle();
    if (error) throw error;
    return data;
  }
  const { data, error } = await db.rpc('get_public_profile_completed', { p_profile_id: profile.id });
  if (error) throw error;
  return (data ?? []).find((row) => row.trail_id === trailId) ?? null;
}

// GET /api/profile/users/:username/completed-trails/:trailId/replay
// Point-by-point times of a completed hike, aligned with the trail route (GET /api/trails/:id).
// The pace shape comes from the slope (estimateHikeTime, at the hiker's level); if the completion
// has a duration, the times are scaled so the total matches it. That duration can itself be an
// estimate (completion without GPX: duration_is_estimated), so isEstimated reads that flag too.
export async function getHikeReplay(req, res) {
  const { username, trailId } = req.params;
  if (!isValidUsername(username)) return res.status(400).json({ error: 'Invalid username.' });
  if (!UUID_RE.test(trailId)) return res.status(400).json({ error: 'Invalid trail id' });

  const db = supabaseAsUser(req.token);
  const found = await findVisibleProfile(db, username, req.user.id);
  if (found.status) return res.status(found.status).json({ error: found.error });
  const { profile, isMine } = found;

  const completion = await readCompletion(db, profile, isMine, trailId);
  if (!completion) return res.status(404).json({ error: 'Completed hike not found' });

  const { data: trail, error: trailError } = await db
    .from('trails')
    .select('route_geojson')
    .eq('id', trailId)
    .maybeSingle();
  if (trailError) throw trailError;
  if (!trail) return res.status(404).json({ error: 'Trail not found' });

  const geometry = await readTrailRouteGeometry(db, trailId, trail.route_geojson);
  const level = Number.isInteger(profile.level) ? profile.level : DEFAULT_HIKER_LEVEL;
  const estimated = geometry ? estimateHikeTime(geometry, level) : null;
  if (!estimated) return res.status(422).json({ error: 'This trail has no route to replay.' });

  const recordedSec = completion.duration_sec;
  const hasRecorded = Number.isFinite(recordedSec) && recordedSec > 0;
  const durationSec = hasRecorded ? recordedSec : estimated.durationSec;
  const times = hasRecorded
    ? scaleTimes(estimated.timesGeojson.times, recordedSec / estimated.durationSec)
    : estimated.timesGeojson.times;

  const isEstimated = !hasRecorded || Boolean(completion.duration_is_estimated);
  return res.json({ times, durationSec, isEstimated });
}

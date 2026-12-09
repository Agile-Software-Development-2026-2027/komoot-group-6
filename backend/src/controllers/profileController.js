import { supabaseAsUser } from '../config/supabase.js';
import { isMissingColumn } from '../services/trailsService.js';
import { calculateHikeScore } from '../utils/calculateHikeScore.js';
import { describeLevel } from '../utils/describeLevel.js';
import { estimateHikeTime } from '../utils/estimateHikeTime.js';
import { extractGpxTiming } from '../utils/gpxTiming.js';

const PROFILE_SEARCH_PAGE_SIZE = 20;

// Postgres errors that can come from the insert, with the response to send.
const INSERT_ERRORS = {
  '23505': { status: 409, error: 'Trail already saved' }, // duplicate key: the user has already saved it
  '23503': { status: 404, error: 'Trail not found' }, // the trail does not exist in the trails table
  '42501': { status: 404, error: 'Trail not found' }, // the trail is not visible to this user
  '22P02': { status: 400, error: 'Invalid trail id' }, // the id is not a uuid
};

const COMPLETE_ERRORS = {
  '23505': { status: 409, error: 'Trail already completed' }, // duplicate key: the user has already completed it
  '23503': { status: 404, error: 'Trail not found' }, // the trail does not exist in the trails table
  '22P02': { status: 400, error: 'Invalid trail id' }, // the id is not a uuid
};


// Saves a trail to the logged-in user's profile (saved_trails table, see database/saved_trails.sql).
// requireAuth has already put the user in req.user and the token in req.token.
export async function saveTrail(req, res) {
  const { trailId } = req.body;

  const { error } = await supabaseAsUser(req.token)
    .from('saved_trails')
    .insert({ user_id: req.user.id, trail_id: trailId });

  if (error) {
    const known = INSERT_ERRORS[error.code];
    if (known) return res.status(known.status).json({ error: known.error });
    // Unexpected error: errorHandler takes care of it (500)
    throw error;
  }

  return res.status(201).json({ trailId });
}


// Returns the trails saved by the logged-in user, most recent first: [{ trail_id, created_at }, ...].
// The frontend uses them to show the filled bookmark on the cards of trails already saved.
export async function getSavedTrails(req, res) {
  const { data, error } = await supabaseAsUser(req.token)
    .from('saved_trails')
    .select('trail_id, created_at')
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false });

  // Unexpected error: errorHandler takes care of it (500)
  if (error) throw error;

  return res.json(data ?? []);
}


// Removes a trail from the logged-in user's saved trails (the bookmark becomes empty again).
// If the trail was not saved it is not an error: the result for the user is the same (204).
export async function unsaveTrail(req, res) {
  const { trailId } = req.params;

  const { error } = await supabaseAsUser(req.token)
    .from('saved_trails')
    .delete()
    .eq('user_id', req.user.id)
    .eq('trail_id', trailId);

  if (error) {
    if (error.code === '22P02') return res.status(400).json({ error: 'Invalid trail id' }); // the id is not a uuid
    // Unexpected error: errorHandler takes care of it (500)
    throw error;
  }

  return res.status(204).end();
}


// Returns the level saved in the profile of the logged-in user.
// The database calculates it from the points (see database/levels.sql).
async function readLevel(req) {
  const { data, error } = await supabaseAsUser(req.token)
    .from('profiles')
    .select('level')
    .eq('id', req.user.id)
    .single();

  if (error) throw error;
  return data.level;
}

// returns level name from the levels table
async function readLevelName(req, levelNumber) {
  const { data, error } = await supabaseAsUser(req.token)
    .from('levels')
    .select('name')
    .eq('level', levelNumber)
    .maybeSingle();

  if (error) throw error;
  return data?.name ?? null;
}

export async function readTrailRouteGeometry(db, trailId, routeGeojson) {
  if (routeGeojson) return routeGeojson;
  if (typeof db.rpc !== 'function') return null;
  const result = await db.rpc('get_trail', { trail_id: trailId });
  if (!result || result.error) return null;
  const [row] = result.data ?? [];
  return row?.route ?? null;
}

function isMissingDuplicateRpc(error) {
  return error?.code === '42883' || error?.code === 'PGRST202';
}

// Marks a trail as completed in the logged-in user's profile (completed_trails table, see database/completed_trails.sql).
// requireAuth has already put the user in req.user and the token in req.token.
export async function completeTrail(req, res) {
  const { trailId, durationMin } = req.body;
  const db = supabaseAsUser(req.token);

  // Fetch trail info to get difficulty, distance and route for points & duration estimation
  const { data: trail, error: trailError } = await db
    .from('trails')
    .select('difficulty, length_m, route_geojson')
    .eq('id', trailId)
    .single();

  if (trailError) {
    if (trailError.code === 'PGRST116') {
      return res.status(404).json({
        error: 'Trail not found'
      });
    }
    throw trailError;
  }
  if (!trail) {
    return res.status(404).json({
      error: 'Trail not found'
    });
  }

  // Level before the insert: the points and estimated speed depend on it
  const levelBefore = await readLevel(req);
  // Older catalogue trails can omit the CAI grade. Score those as T.
  const difficulty = trail.difficulty ?? 'T';
  const pointsEarned = calculateHikeScore(difficulty, trail.length_m, levelBefore);

  const completion = { user_id: req.user.id, trail_id: trailId, points_earned: pointsEarned };
  let timingSummary = null;

  if (durationMin != null) {
    completion.duration_min = durationMin;
  } else {
    const geometry = await readTrailRouteGeometry(db, trailId, trail.route_geojson);
    const estimated = geometry ? estimateHikeTime(geometry, levelBefore) : null;
    if (estimated) {
      completion.duration_min = estimated.durationMin;
      completion.duration_sec = estimated.durationSec;
      completion.avg_speed_kmh = estimated.avgSpeedKmh;
      completion.duration_is_estimated = true;
      completion.route_times_geojson = estimated.timesGeojson;
      timingSummary = {
        durationMin: estimated.durationMin,
        durationSec: estimated.durationSec,
        avgSpeedKmh: estimated.avgSpeedKmh,
        isEstimated: true,
      };
    }
  }

  const { error } = await db
    .from('completed_trails')
    .insert(completion);

  if (error) {
    const known = COMPLETE_ERRORS[error.code];
    if (known) return res.status(known.status).json({ error: known.error });
    // Unexpected error: errorHandler takes care of it (500)
    throw error;
  }

  // The database trigger has already updated the level with the new points
  const level = await readLevel(req);
  // retrieve level name from database
  const levelName = await readLevelName(req, level);
  return res.status(201).json({
    trailId,
    pointsEarned,
    level,
    levelName,
    levelUp: level > levelBefore,
    ...(timingSummary ?? {}),
  });
}

// Marks a trail as completed using an uploaded GPX file (extracting real <time> or estimating by level).
// Supports overwriting timing columns on an already-completed trail without re-awarding points.
export async function completeTrailFromGpx(req, res) {
  const db = supabaseAsUser(req.token);
  const trailId = req.body.trailId.trim().toLowerCase();
  const overwrite = req.body.overwrite === 'true' || req.body.overwrite === true;

  const { data: trail, error: trailError } = await db
    .from('trails')
    .select('id, difficulty, length_m, is_public')
    .eq('id', trailId)
    .maybeSingle();

  if (trailError) {
    if (trailError.code === '22P02') return res.status(400).json({ error: 'Invalid trail id' });
    throw trailError;
  }
  if (!trail) {
    return res.status(404).json({ error: 'Trail not found' });
  }

  // Verify server-side that the GPX actually matches the target public trail (anti-tampering for timeboard).
  if (trail.is_public !== false && typeof db.rpc === 'function') {
    const overlap = await db.rpc('find_duplicate_public_trail', {
      p_route_geojson: req.gpxTrail.geometry,
    });
    if (overlap?.error && !isMissingDuplicateRpc(overlap.error)) {
      throw overlap.error;
    }
    if (overlap && !overlap.error) {
      const [match] = overlap.data ?? [];
      if (!match || match.id !== trailId) {
        return res.status(422).json({ error: 'The uploaded GPX does not match this trail.' });
      }
    }
  }

  const levelBefore = await readLevel(req);
  const timing = extractGpxTiming(req.gpx, levelBefore);
  if (!timing) {
    return res.status(422).json({ error: 'Could not determine hike timing from this GPX.' });
  }

  const timingRow = {
    duration_min: timing.durationMin,
    duration_sec: timing.durationSec,
    avg_speed_kmh: timing.avgSpeedKmh,
    duration_is_estimated: timing.isEstimated,
    route_times_geojson: timing.timesGeojson,
  };

  const { data: existing, error: existingError } = await db
    .from('completed_trails')
    .select('trail_id, points_earned')
    .eq('user_id', req.user.id)
    .eq('trail_id', trailId)
    .maybeSingle();
  if (existingError) throw existingError;

  if (existing) {
    if (!overwrite) {
      return res.status(409).json({ error: 'Trail already completed' });
    }
    const { error: updateError } = await db
      .from('completed_trails')
      .update({ ...timingRow, completed_at: new Date().toISOString() })
      .eq('user_id', req.user.id)
      .eq('trail_id', trailId);
    if (updateError) throw updateError;

    const levelName = await readLevelName(req, levelBefore);
    return res.status(200).json({
      trailId,
      overwritten: true,
      pointsEarned: existing.points_earned ?? 0,
      level: levelBefore,
      levelName,
      levelUp: false,
      durationMin: timing.durationMin,
      durationSec: timing.durationSec,
      avgSpeedKmh: timing.avgSpeedKmh,
      isEstimated: timing.isEstimated,
      hasTime: timing.hasTime,
    });
  }

  const difficulty = trail.difficulty ?? 'T';
  const pointsEarned = calculateHikeScore(difficulty, trail.length_m, levelBefore);
  const { error: insertError } = await db
    .from('completed_trails')
    .insert({
      user_id: req.user.id,
      trail_id: trailId,
      points_earned: pointsEarned,
      ...timingRow,
    });

  if (insertError) {
    const known = COMPLETE_ERRORS[insertError.code];
    if (known) return res.status(known.status).json({ error: known.error });
    throw insertError;
  }

  const level = await readLevel(req);
  const levelName = await readLevelName(req, level);
  return res.status(201).json({
    trailId,
    overwritten: false,
    pointsEarned,
    level,
    levelName,
    levelUp: level > levelBefore,
    durationMin: timing.durationMin,
    durationSec: timing.durationSec,
    avgSpeedKmh: timing.avgSpeedKmh,
    isEstimated: timing.isEstimated,
    hasTime: timing.hasTime,
  });
}


// Returns the list of trails completed by the logged-in user.
export async function getCompletedTrails(req, res) {
  const db = supabaseAsUser(req.token);
  let { data, error } = await db
    .from('completed_trails')
    .select('trail_id, completed_at, duration_min, duration_sec, avg_speed_kmh, duration_is_estimated')
    .order('completed_at', { ascending: false });

  if (isMissingColumn(error)) {
    const legacy = await db
      .from('completed_trails')
      .select('trail_id, completed_at, duration_min')
      .order('completed_at', { ascending: false });
    data = legacy.data;
    error = legacy.error;
  }

  if (error) {
    throw error;
  }

  return res.json(data ?? []);
}


export async function searchPublicProfiles(req, res) {
  const { q, after } = req.query;
  const query = typeof q === 'string' ? q.trim() : '';
  if (!query || query.includes('\0')) {
    return res.status(400).json({ error: 'Enter a username to search for.' });
  }
  if (after !== undefined && (typeof after !== 'string' || !after || after.includes('\0'))) {
    return res.status(400).json({ error: 'Invalid profile search cursor.' });
  }

  // Escape regex operators to match the typed text literally within the username.
  const literalQuery = query.replace(/[.*+?^{}$()|[\]\\]/g, '\\$&');
  const db = supabaseAsUser(req.token);
  const matches = db
    .from('profiles')
    .select('id, username, display_name, bio, level')
    .eq('is_public', true)
    .regexIMatch('username', literalQuery)
    .order('username')
    .limit(PROFILE_SEARCH_PAGE_SIZE + 1);
  if (after !== undefined) matches.gt('username', after);

  const { data, error } = await matches;
  if (error) throw error;

  const rows = data ?? [];
  const page = rows.slice(0, PROFILE_SEARCH_PAGE_SIZE);
  const pointsByProfile = new Map();

  if (page.length > 0) {
    const { data: totals, error: pointsError } = await db.rpc('get_public_profile_points', {
      p_profile_ids: page.map((row) => row.id),
    });
    // A database without the optional points function can still serve profile search.
    if (pointsError && pointsError.code !== 'PGRST202') {
      console.error('Could not load public profile points', pointsError);
    }
    for (const row of totals ?? []) {
      pointsByProfile.set(row.profile_id, row.total_points);
    }
  }

  const profiles = page.map((row) => ({
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    bio: row.bio,
    level: row.level,
    isMine: row.id === req.user.id,
    totalPoints: pointsByProfile.get(row.id) ?? null,
  }));
  const nextCursor = rows.length > PROFILE_SEARCH_PAGE_SIZE ? profiles.at(-1).username : null;
  return res.set('Cache-Control', 'no-store').json({ profiles, nextCursor });
}

export function isValidUsername(username) {
  return Boolean(username.trim()) && !username.includes('\0');
}

// Reads a profile by username and checks that the caller can see it:
// { profile, isMine } or { status, error } (404 unknown username, 403 private profile of someone else).
export async function findVisibleProfile(db, username, userId) {
  const { data: profile, error } = await db
    .from('profiles')
    .select('id, username, display_name, bio, level, created_at, is_public')
    .eq('username', username)
    .maybeSingle();
  if (error) throw error;

  if (!profile) return { status: 404, error: 'Profile not found' };
  const isMine = profile.id === userId;
  if (!profile.is_public && !isMine) return { status: 403, error: 'Profile is private' };
  return { profile, isMine };
}

// Returns the public page of a profile, found by username: level, points and completed trails.
// A private profile answers 403 (only its owner can open it), an unknown username 404.
export async function getPublicProfile(req, res) {
  const { username } = req.params;
  if (!isValidUsername(username)) {
    return res.status(400).json({ error: 'Invalid username.' });
  }

  const db = supabaseAsUser(req.token);
  const found = await findVisibleProfile(db, username, req.user.id);
  if (found.status) return res.status(found.status).json({ error: found.error });
  const { profile, isMine } = found;

  const [points, completed, levels] = await Promise.all([
    db.rpc('get_public_profile_points', { p_profile_ids: [profile.id] }),
    db.rpc('get_public_profile_completed', { p_profile_id: profile.id }),
    db.from('levels').select('level, min_points, name'),
  ]);
  const failure = completed.error ?? levels.error;
  if (failure) throw failure;
  // The points function is optional (see profile search): without it the total is unknown
  if (points.error && points.error.code !== 'PGRST202') {
    console.error('Could not load public profile points', points.error);
  }

  const totalPoints = points.data?.[0]?.total_points ?? 0;
  return res.set('Cache-Control', 'no-store').json({
    username: profile.username,
    displayName: profile.display_name,
    bio: profile.bio,
    createdAt: profile.created_at,
    isMine,
    totalPoints,
    completedTrails: (completed.data ?? []).map((row) => ({
      trailId: row.trail_id,
      completedAt: row.completed_at,
    })),
    level: describeLevel(profile.level, totalPoints, levels.data ?? []),
  });
}

// PostgREST answers PGRST116 when .single() finds no row:
// the profile does not exist, or the RLS policies do not let the user touch it.
const NO_ROWS = 'PGRST116';

// Returns whether the logged-in user's profile is public: { isPublic } (column profiles.is_public,
// see database/profiles_visibility.sql). Profiles are private by default.
export async function getVisibility(req, res) {
  const { data, error } = await supabaseAsUser(req.token)
    .from('profiles')
    .select('is_public')
    .eq('id', req.user.id)
    .single();

  if (error) {
    if (error.code === NO_ROWS) return res.status(404).json({ error: 'Profile not found' });
    // Unexpected error: errorHandler takes care of it (500)
    throw error;
  }

  return res.json({ isPublic: data.is_public });
}


// Makes the logged-in user's profile public or private. The body { isPublic } has already been checked
// by validateVisibility. Answers with the saved value.
export async function setVisibility(req, res) {
  const { isPublic } = req.body;

  const { data, error } = await supabaseAsUser(req.token)
    .from('profiles')
    .update({ is_public: isPublic })
    .eq('id', req.user.id)
    .select('is_public')
    .single();

  if (error) {
    if (error.code === NO_ROWS) return res.status(404).json({ error: 'Profile not found' });
    // Unexpected error: errorHandler takes care of it (500)
    throw error;
  }

  return res.json({ isPublic: data.is_public });
}


// Removes a completed trail from the logged-in user's profile.
export async function uncompleteTrail(req, res) {
  const { trailId } = req.params;
  console.log(`Uncompleting trail ${trailId} for user ${req.user.id}`);

  const { error } = await supabaseAsUser(req.token)
    .from('completed_trails')
    .delete()
    .eq('user_id', req.user.id)
    .eq('trail_id', trailId);

  if (error) {
    if (error.code === '22P02') return res.status(400).json({ error: 'Invalid trail id' });
    throw error;
  }

  return res.status(204).end();
}

// Returns the points of the logged-in user, how many trails they completed and their level.
export async function getProfilePoints(req, res) {
  const db = supabaseAsUser(req.token);

  // The three reads do not depend on each other: they run at the same time
  const [points, level, levels] = await Promise.all([
    db.from('completed_trails').select('points_earned').eq('user_id', req.user.id),
    readLevel(req),
    db.from('levels').select('level, min_points, name'),
  ]);

  // Unexpected error: errorHandler takes care of it (500)
  const error = points.error ?? levels.error;
  if (error) throw error;

  const totalPoints = points.data.reduce((sum, row) => sum + row.points_earned, 0);

  return res.json({
    totalPoints,
    completedRoutes: points.data.length,
    level: describeLevel(level, totalPoints, levels.data),
  });
}

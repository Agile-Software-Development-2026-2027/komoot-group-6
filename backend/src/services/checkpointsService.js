import { supabase } from '../config/supabase.js';

export function isMissingCheckpointsMigration(error) {
  return error?.code === '42P01'
    || error?.code === 'PGRST205'
    || error?.code === '42883'
    || error?.code === 'PGRST202'
    || error?.code === '42703'
    || error?.code === 'PGRST204'
    || (error?.code === '23514' && error.message?.includes('checkpoints_kind_check'));
}

export function toCheckpointRows(trailId, waypoints) {
  return waypoints.map((wp, index) => ({
    trail_id: trailId,
    name: wp.name,
    description: wp.description ?? null,
    kind: wp.kind,
    position: wp.position ?? index,
    location: `SRID=4326;POINT(${wp.lng} ${wp.lat})`,
    elevation_m: wp.elevationM ?? null,
  }));
}

export function toWaypoint(row, fallbackCoordinates = null) {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? null,
    kind: row.kind ?? 'waypoint',
    position: row.position ?? 0,
    elevationM: row.elevation_m ?? null,
    lng: row.lng ?? fallbackCoordinates?.lng ?? null,
    lat: row.lat ?? fallbackCoordinates?.lat ?? null,
  };
}

/**
 * Inserts the validated waypoints of an uploaded trail into public.checkpoints.
 * When skipIfPresent is true (used on idempotent retries), existing rows for the
 * same trail are preserved instead of inserted a second time.
 */
export async function saveTrailCheckpoints(trailId, waypoints, db, { skipIfPresent = false } = {}) {
  if (!waypoints?.length) return [];

  if (skipIfPresent) {
    const { data: existing, error: checkError } = await db.from('checkpoints')
      .select('id')
      .eq('trail_id', trailId)
      .limit(1);
    if (checkError) throw checkError;
    if (existing?.length) return [];
  }

  const rows = toCheckpointRows(trailId, waypoints);
  const { data, error } = await db.from('checkpoints')
    .insert(rows)
    .select('id, name, description, kind, position, elevation_m');
  if (error) throw error;

  const saved = data ?? [];
  return saved.map((row, index) => toWaypoint(row, waypoints[row.position ?? index] ?? waypoints[index]));
}

/**
 * Replaces all checkpoints of a trail owned by the authenticated user.
 */
export async function replaceTrailCheckpoints(trailId, waypoints, db) {
  const { error: deleteError } = await db.from('checkpoints')
    .delete()
    .eq('trail_id', trailId);
  if (deleteError) throw deleteError;

  if (!waypoints?.length) return [];
  return saveTrailCheckpoints(trailId, waypoints, db);
}

/**
 * Reads the ordered waypoints of one visible trail via get_trail_checkpoints.
 * Falls back to [] when the checkpoints RPC migration is not yet applied.
 */
export async function getTrailCheckpoints(trailId, db = supabase) {
  const result = await db.rpc('get_trail_checkpoints', { p_trail_id: trailId });
  if (!result) return [];
  const { data, error } = result;
  if (error) {
    if (isMissingCheckpointsMigration(error)) return [];
    throw new Error(`Could not load trail waypoints: ${error.message}`);
  }
  return (data ?? []).map((row) => toWaypoint(row));
}

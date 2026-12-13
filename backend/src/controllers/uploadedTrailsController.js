import { supabaseAsUser } from '../config/supabase.js';
import { MAX_COVER_BYTES } from '../config/gpx.config.js';
import { UUID_RE } from '../middlewares/validateTrailQuery.js';
import {
  isMissingCheckpointsMigration,
  replaceTrailCheckpoints,
  saveTrailCheckpoints,
} from '../services/checkpointsService.js';
import { discardTrailCover, publishTrailCover, stageTrailCover } from '../services/trailCovers.js';
import { getTrailById, isMissingColumn, toTrailFeature } from '../services/trailsService.js';
import { parseUploadTrailTags, validateTrailTags } from '../utils/validateTrailTags.js';
import { parseWaypoints } from '../utils/validateWaypoints.js';

const TRAIL_TYPES = ['hiking', 'alpine', 'via_ferrata', 'trail_running'];
const DIFFICULTIES = ['T', 'E', 'EE', 'EEA'];
const DUPLICATE_MESSAGE = 'A similar public trail already exists.';
const TAGS_MIGRATION_MESSAGE = 'Trail tags are waiting for the database migration.';
const UPLOAD_COLUMNS = 'id, name, difficulty, length_m, is_public, created_at';

function textField(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function validJpeg(cover) {
  if (cover?.mimetype !== 'image/jpeg') return false;
  const bytes = cover.buffer;
  return bytes.length >= 5
    && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9;
}

async function duplicateResponse(res, error, db) {
  const existingTrailId = error.details;
  let existingTrailName = null;
  if (db && existingTrailId) {
    try {
      const { data } = await db.from('trails')
        .select('name')
        .eq('id', existingTrailId)
        .maybeSingle();
      existingTrailName = data?.name ?? null;
    } catch {
      // Keep the 409 response even if looking up the trail name fails.
    }
  }
  return res.status(409).json({
    error: DUPLICATE_MESSAGE,
    existingTrailId,
    ...(existingTrailName ? { existingTrailName } : {}),
  });
}

function findOwnedUpload(db, id, ownerId, { checkTags = false } = {}) {
  return db.from('trails')
    .select(checkTags ? 'id, image_url, trail_tags(tags)' : 'id, image_url')
    .eq('id', id)
    .eq('created_by', ownerId)
    .eq('source', 'gpx')
    .maybeSingle();
}

async function saveInitialTrailTags(db, trailId, tags) {
  if (tags.length === 0) return;

  // A retry can fill in missing tags, but must preserve subsequent edits.
  const { error } = await db.from('trail_tags')
    .upsert({ trail_id: trailId, tags }, { onConflict: 'trail_id', ignoreDuplicates: true });
  if (error) throw error;
}

async function sendExistingUpload(res, db, upload, waypoints, tags) {
  await publishTrailCover(upload.image_url);
  await saveInitialTrailTags(db, upload.id, tags);
  if (waypoints.length > 0) {
    try {
      await saveTrailCheckpoints(upload.id, waypoints, db, { skipIfPresent: true });
    } catch (error) {
      if (isMissingCheckpointsMigration(error)) {
        return res.status(503).json({ error: 'Waypoints are waiting for the database migration.' });
      }
      throw error;
    }
  }
  const trail = await getTrailById(upload.id, db);
  if (!trail) return res.status(404).json({ error: 'Trail not found' });
  return res.json({ ...trail, geometry: { type: 'Point', coordinates: trail.properties.startPoint } });
}

async function discardCover(path) {
  try {
    await discardTrailCover(path);
  } catch (error) {
    console.warn('Could not remove an unused trail cover:', error.message);
  }
}

export async function createUploadedTrail(req, res) {
  const { uploadId, trailType, difficulty, isPublic } = req.body;
  const cover = req.files?.cover?.[0];
  const name = textField(req.body.name);
  const description = textField(req.body.description);
  if (typeof uploadId !== 'string' || !UUID_RE.test(uploadId)) {
    return res.status(400).json({ error: 'Invalid upload id.' });
  }
  const trailId = uploadId.toLowerCase();
  if (!name || name.length > 100 || name.includes('\0')) {
    return res.status(400).json({ error: 'Enter a trail name of up to 100 characters.' });
  }
  if (!description || description.length > 2000 || description.includes('\0')) {
    return res.status(400).json({ error: 'Enter a description of up to 2,000 characters.' });
  }
  if (!TRAIL_TYPES.includes(trailType) || !DIFFICULTIES.includes(difficulty)) {
    return res.status(400).json({ error: 'Select an activity and difficulty.' });
  }
  if (isPublic !== 'true' && isPublic !== 'false') {
    return res.status(400).json({ error: 'Choose public or private visibility.' });
  }
  if (cover?.size > MAX_COVER_BYTES) {
    return res.status(413).json({ error: 'The JPEG cover must be 512 KB or smaller.' });
  }
  if (!validJpeg(cover)) {
    return res.status(400).json({ error: 'Choose a valid JPEG cover photo up to 512 KB.' });
  }
  const { waypoints, error: waypointsError } = parseWaypoints(req.body.waypoints);
  if (waypointsError) {
    return res.status(400).json({ error: waypointsError });
  }
  const { tags, error: tagsError } = parseUploadTrailTags(req.body.tags);
  if (tagsError) return res.status(400).json({ error: tagsError });

  const ownerId = req.user.id;
  const db = supabaseAsUser(req.token);
  const trail = req.gpxTrail;
  const [lng, lat] = trail.startPoint;
  const row = {
    id: trailId,
    name,
    description,
    trail_type: trailType,
    difficulty,
    is_public: isPublic === 'true',
    start_point: `SRID=4326;POINT(${lng} ${lat})`,
    route_geojson: trail.geometry,
    length_m: trail.lengthM,
    ascent_m: trail.ascentM,
    descent_m: trail.descentM,
    max_elevation_m: trail.highestM,
    est_duration_min: trail.durationMin,
    source: 'gpx',
    created_by: ownerId,
  };

  const { data: existing, error: lookupError } = await findOwnedUpload(db, trailId, ownerId, {
    checkTags: tags.length > 0,
  });
  if (lookupError?.code === 'PGRST200') {
    return res.status(503).json({ error: TAGS_MIGRATION_MESSAGE });
  }
  if (isMissingColumn(lookupError)) {
    return res.status(503).json({ error: 'GPX uploads are waiting for the database migration.' });
  }
  if (lookupError) throw lookupError;
  if (existing) return sendExistingUpload(res, db, existing, waypoints, tags);

  // Each attempt stages its own photo. The row selects which file is used.
  row.image_url = await stageTrailCover(trailId, ownerId, cover.buffer);
  const { data, error, status } = await db.from('trails')
    .upsert(row, { onConflict: 'id', ignoreDuplicates: true })
    .select('id')
    .maybeSingle();
  if (error) {
    const statementCanceled = error.code === '57014';
    // A gateway timeout can arrive after the database saved the trail.
    if (error.code?.startsWith('23') || error.code === '42501' || isMissingColumn(error) || statementCanceled) {
      await discardCover(row.image_url);
    }
    if (error.code === '23505' && error.message === DUPLICATE_MESSAGE) return duplicateResponse(res, error, db);
    if (error.code === '23514' && error.message?.includes('trails_image_url_https')) {
      return res.status(503).json({ error: 'Trail cover paths are waiting for the database migration.' });
    }
    if (status === 504 || statementCanceled) {
      console.warn('GPX save timed out:', error.message);
      return res.status(504).json({ error: 'The server took too long to confirm the save. Try again from this dialog.' });
    }
    throw error;
  }
  if (!data) {
    await discardCover(row.image_url);
    const { data: ownTrail, error: readError } = await findOwnedUpload(db, trailId, ownerId);
    if (readError) throw readError;
    if (!ownTrail) return res.status(409).json({ error: 'This upload id is already in use.' });
    return sendExistingUpload(res, db, ownTrail, waypoints, tags);
  }

  await publishTrailCover(row.image_url);
  await saveInitialTrailTags(db, trailId, tags);
  let savedWaypoints = [];
  if (waypoints.length > 0) {
    try {
      savedWaypoints = await saveTrailCheckpoints(trailId, waypoints, db, { skipIfPresent: true });
    } catch (checkpointError) {
      if (isMissingCheckpointsMigration(checkpointError)) {
        return res.status(503).json({ error: 'Waypoints are waiting for the database migration.' });
      }
      throw checkpointError;
    }
  }
  const feature = toTrailFeature({ ...row, lng, lat });
  if (savedWaypoints.length > 0) feature.properties.waypoints = savedWaypoints;
  return res.status(201).json(feature);
}

export async function listUploadedTrails(req, res) {
  const db = supabaseAsUser(req.token);
  const query = (columns) => db.from('trails')
    .select(columns)
    .eq('created_by', req.user.id)
    .eq('source', 'gpx')
    .order('created_at', { ascending: false });
  const { data, error } = await query(`${UPLOAD_COLUMNS}, trail_tags(tags)`);
  res.set('Cache-Control', 'no-store');

  if (error?.code === 'PGRST200') {
    const uploads = await query(UPLOAD_COLUMNS);
    if (uploads.error) throw uploads.error;
    return res.json(uploads.data ?? []);
  }
  if (error) throw error;
  return res.json((data ?? []).map(({ trail_tags, ...trail }) => ({
    ...trail,
    tags: trail_tags?.tags ?? [],
  })));
}

export async function updateTrailTags(req, res) {
  const { tags, error: validationError } = validateTrailTags(req.body?.tags);
  if (validationError) return res.status(400).json({ error: validationError });

  const db = supabaseAsUser(req.token);
  const { id } = req.params;
  const { data: trail, error: lookupError } = await findOwnedUpload(db, id, req.user.id, { checkTags: true });
  if (lookupError?.code === 'PGRST200') {
    return res.status(503).json({ error: TAGS_MIGRATION_MESSAGE });
  }
  if (lookupError) throw lookupError;
  if (!trail) return res.status(404).json({ error: 'Trail not found' });

  const { error } = await db.from('trail_tags')
    .upsert({ trail_id: id, tags }, { onConflict: 'trail_id' });
  if (error) throw error;
  return res.json({ tags });
}

export async function changeTrailVisibility(req, res) {
  const isPublic = req.body?.isPublic;
  if (typeof isPublic !== 'boolean') {
    return res.status(400).json({ error: 'Choose public or private visibility.' });
  }
  const db = supabaseAsUser(req.token);
  const { data, error } = await db.from('trails')
    .update({ is_public: isPublic })
    .eq('id', req.params.id)
    .eq('created_by', req.user.id)
    .eq('source', 'gpx')
    .select(UPLOAD_COLUMNS)
    .maybeSingle();
  if (error?.code === '23505' && error.message === DUPLICATE_MESSAGE) return duplicateResponse(res, error, db);
  if (error) throw error;
  if (!data) return res.status(404).json({ error: 'Trail not found' });
  return res.json(data);
}

export async function updateTrailWaypoints(req, res) {
  const { waypoints, error: waypointsError } = parseWaypoints(req.body?.waypoints);
  if (waypointsError) {
    return res.status(400).json({ error: waypointsError });
  }

  const db = supabaseAsUser(req.token);
  const trailId = req.params.id.toLowerCase();
  const { data: ownTrail, error: lookupError } = await db.from('trails')
    .select('id')
    .eq('id', trailId)
    .eq('created_by', req.user.id)
    .maybeSingle();
  if (lookupError) throw lookupError;
  if (!ownTrail) {
    return res.status(404).json({ error: 'Trail not found' });
  }

  try {
    const saved = await replaceTrailCheckpoints(trailId, waypoints, db);
    return res.json({ trailId, waypoints: saved });
  } catch (error) {
    if (isMissingCheckpointsMigration(error)) {
      return res.status(503).json({ error: 'Waypoints are waiting for the database migration.' });
    }
    throw error;
  }
}

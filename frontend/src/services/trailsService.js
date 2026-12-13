import { TRAIL_TIMES_SIZE } from '../config/leaderboard.config.js';
import { ApiError, apiRequest } from './api.js';
import { CAI_TO_DIFFICULTY } from '../config/difficulty.config.js';

// Backend calls about trails.
// An authenticated request includes the user's own private trails.

// Trails that start inside the area [minLng, minLat, maxLng, maxLat].
// Returns a FeatureCollection of points (the starting points).
export function getTrailsInBounds(bbox, request = apiRequest) {
  return request(`/trails?bbox=${bbox.join(',')}`);
}

// A trail with the full route: a Feature whose geometry is the route.
export function getTrail(id, request = apiRequest, { includeCover = false } = {}) {
  const cover = includeCover ? '?cover=1' : '';
  return request(`/trails/${encodeURIComponent(id)}${cover}`);
}

export function getTrailCover(id, request = apiRequest) {
  return request(`/trails/${encodeURIComponent(id)}/cover`, { asBlob: true });
}

export function updateTrailWaypoints(authFetch, trailId, waypoints = []) {
  const payload = waypoints.map(({ kind, name, description, lng, lat, elevationM }) => ({
    kind,
    name,
    description: description || null,
    lng,
    lat,
    ...(Number.isFinite(elevationM) ? { elevationM } : {}),
  }));
  return authFetch(`/trails/${encodeURIComponent(trailId)}/checkpoints`, {
    method: 'PUT',
    body: { waypoints: payload },
  });
}

export function getTrailComments(trailId, cursor, request = apiRequest) {
  const path = `/trails/${encodeURIComponent(trailId)}/comments`;
  const query = cursor && new URLSearchParams({ beforeAt: cursor.createdAt, beforeId: cursor.id });
  return request(query ? `${path}?${query}` : path);
}

export function postTrailComment(authFetch, trailId, body) {
  return authFetch(`/trails/${encodeURIComponent(trailId)}/comments`, { method: 'POST', body: { body } });
}

export function deleteTrailComment(authFetch, trailId, commentId) {
  return authFetch(`/trails/${encodeURIComponent(trailId)}/comments/${encodeURIComponent(commentId)}`, {
    method: 'DELETE',
  });
}

// CAI grade -> level of the cards: it lives in config/difficulty.config.js.
// Also exported from here for the files that still import it from the service (the map filter).
export { CAI_TO_DIFFICULTY };

function toLngLat(point) {
  const isValid = Array.isArray(point) && point.length >= 2 && point.slice(0, 2).every(Number.isFinite);
  return isValid ? [point[0], point[1]] : null;
}

// Converts a trail from the response into the format used by the cards.
// Each trail is a GeoJSON Feature: the geometry is the starting point, the data is in properties.
function toTrail(feature) {
  const props = feature?.properties ?? {};
  return {
    id: props.id ?? feature?.id,
    name: props.name,
    // CAI grade -> level of the cards (config/difficulty.config.js); a level that is not in the table stays as it is
    difficulty: CAI_TO_DIFFICULTY[props.difficulty] ?? props.difficulty ?? null,
    lengthM: props.lengthM,
    elevationGainM: props.ascentM,
    estDurationMin: props.estDurationMin ?? null,
    distanceM: props.distanceM,
    start: toLngLat(feature?.geometry?.coordinates),
    imageUrl: props.imageUrl ?? null,
    ...(props.hasLocalCover ? { hasLocalCover: true } : {}),
    saved: Boolean(props.saved),
  };
}

// Trails within radiusKm of the point (lat, lng), closest first.
// The backend wants the radius in meters and answers with a FeatureCollection.
export async function getNearbyTrails(authFetch, { lat, lng, radiusKm }) {
  const query = new URLSearchParams({ lat, lng, radius: Math.round(radiusKm * 1000) });
  const data = await authFetch(`/trails/nearby?${query}`);
  console.log('getNearbyTrails', data);
  return (data?.features ?? []).map(toTrail);
}

// Saves the trail to the user's profile.
// Returns 'saved' if it was saved now, 'already-saved' if it was already in the profile (409):
// it is not an error, but the card shows a different message.
export async function saveTrail(authFetch, trailId) {
  try {
    await authFetch('/profile/saved-trails', { method: 'POST', body: { trailId } });
    return 'saved';
  } catch (err) {
    if (err instanceof ApiError && err.status === 409) return 'already-saved';
    throw err;
  }
}

// Trails saved by the logged-in user: [{ trail_id, created_at }, ...].
// Used to show the filled bookmark on trails already saved (even after a new login).
export async function getSavedTrails(authFetch) {
  return authFetch('/profile/saved-trails');
}

// Removes the trail from the saved ones in the user's profile (the bookmark becomes empty again).
export async function unsaveTrail(authFetch, trailId) {
  await authFetch(`/profile/saved-trails/${encodeURIComponent(trailId)}`, { method: 'DELETE' });
}


// if it was already completed 409 the result for the user is the same, so it is not an error
export async function completeTrail(authFetch, trailId, durationMin) {
  const body = { trailId };
  if (durationMin != null) body.durationMin = durationMin;
  try {
    // send completion request and return received points and level data
    return await authFetch('/profile/completed-trails', { method: 'POST', body });
  } catch (err) {
    if (!(err instanceof ApiError && err.status === 409)) throw err;
    return undefined;
  }
}

// Returns the list of trails completed by the logged-in user.
export async function getCompletedTrails(authFetch) {
  return authFetch('/profile/completed-trails');
}

// Removes the trail from the completed ones in the user's profile.
export async function uncompleteTrail(authFetch, trailId) {
  await authFetch(`/profile/completed-trails/${trailId}`, { method: 'DELETE' });
}

// Likes of the trail. All three answer with { trailId, count, liked }:
// count = total likes of all users, liked = true if the logged-in user's like is among them.
export async function getTrailLikes(authFetch, trailId) {
  return authFetch(`/trails/${encodeURIComponent(trailId)}/likes`);
}

// Adds the like. If it was already there, the backend still answers with the updated total.
export async function likeTrail(authFetch, trailId) {
  return authFetch(`/trails/${encodeURIComponent(trailId)}/likes`, { method: 'POST' });
}

// Removes the like and returns the updated total.
export async function unlikeTrail(authFetch, trailId) {
  return authFetch(`/trails/${encodeURIComponent(trailId)}/likes`, { method: 'DELETE' });
}

// Times of the trail, fastest first. Each entry:
// { rank, username, displayName, level, durationSec, isEstimated, fromGpx, completedAt, isMine }.
// Estimated times come last with rank null; the user's own time is added at the end when it is further down.
export async function getTrailTimes(authFetch, trailId, limit = TRAIL_TIMES_SIZE) {
  const data = await authFetch(`/trails/${encodeURIComponent(trailId)}/times?limit=${limit}`);
  return data?.times ?? [];
}


//Returns the total points of the logged-in user.
export async function getProfilePoints(authFetch) {
  return authFetch('/profile/points');
}
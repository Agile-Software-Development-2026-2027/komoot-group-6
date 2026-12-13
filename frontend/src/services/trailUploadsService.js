export function validateGpxFile(authFetch, file) {
  const body = new FormData();
  body.append('file', file);
  return authFetch('/gpx/parse', { method: 'POST', body });
}

function splitTags(text) {
  return text.split(',').map((tag) => tag.trim()).filter(Boolean);
}

export function uploadTrail(
  authFetch,
  { file, id, name, description, trailType, difficulty, isPublic, coverImage, waypoints = [], tagsText = '' }
) {
  const body = new FormData();
  body.append('file', file);
  body.append('uploadId', id);
  body.append('name', name.trim());
  body.append('description', description.trim());
  body.append('trailType', trailType);
  body.append('difficulty', difficulty);
  body.append('isPublic', String(isPublic));
  body.append('cover', coverImage, 'cover.jpg');
  const tags = splitTags(tagsText);
  if (tags.length > 0) body.append('tags', JSON.stringify(tags));
  if (waypoints.length > 0) {
    const payload = waypoints.map(({ kind, name: wpName, description: wpDescription, lng, lat, elevationM }) => ({
      kind,
      name: wpName,
      description: wpDescription || null,
      lng,
      lat,
      ...(Number.isFinite(elevationM) ? { elevationM } : {}),
    }));
    body.append('waypoints', JSON.stringify(payload));
  }
  return authFetch('/trails', { method: 'POST', body });
}

export function getUploadedTrails(authFetch) {
  return authFetch('/profile/uploaded-trails');
}

export function updateTrailTags(authFetch, id, tagsText) {
  return authFetch(`/trails/${encodeURIComponent(id)}/tags`, {
    method: 'PUT',
    body: { tags: splitTags(tagsText) },
  });
}

export function updateTrailVisibility(authFetch, id, isPublic) {
  return authFetch(`/trails/${encodeURIComponent(id)}/visibility`, {
    method: 'PATCH',
    body: { isPublic },
  });
}

export function completeTrailFromGpx(authFetch, trailId, file, { overwrite = false } = {}) {
  const body = new FormData();
  body.append('file', file);
  body.append('trailId', trailId);
  body.append('overwrite', String(Boolean(overwrite)));
  return authFetch('/profile/completed-trails/from-gpx', { method: 'POST', body });
}

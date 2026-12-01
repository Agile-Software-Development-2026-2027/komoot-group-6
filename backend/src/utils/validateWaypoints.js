import {
  MAX_WAYPOINT_DESCRIPTION_LENGTH,
  MAX_WAYPOINT_NAME_LENGTH,
  MAX_WAYPOINTS_PER_TRAIL,
  WAYPOINT_KINDS,
} from '../config/gpx.config.js';

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isValidCoordinate(value, maxAbs) {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= maxAbs;
}

/**
 * Parses and validates the optional "waypoints" payload sent during GPX upload.
 * Returns either { waypoints } with normalized entries or { error } with a user-facing message.
 */
export function parseWaypoints(raw) {
  if (raw === undefined || raw === null || raw === '') {
    return { waypoints: [] };
  }

  let list = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return { error: 'Waypoints must be a valid JSON array.' };
    }
  }

  if (!Array.isArray(list)) {
    return { error: 'Waypoints must be a JSON array.' };
  }
  if (list.length > MAX_WAYPOINTS_PER_TRAIL) {
    return { error: `You can add up to ${MAX_WAYPOINTS_PER_TRAIL} waypoints per trail.` };
  }

  const waypoints = [];
  for (const [index, item] of list.entries()) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { error: `Waypoint #${index + 1} is invalid.` };
    }

    const name = cleanText(item.name);
    if (!name || name.length > MAX_WAYPOINT_NAME_LENGTH || name.includes('\0')) {
      return {
        error: `Waypoint #${index + 1}: enter a name of up to ${MAX_WAYPOINT_NAME_LENGTH} characters.`,
      };
    }

    let description = null;
    if (item.description !== undefined && item.description !== null) {
      if (typeof item.description !== 'string' || item.description.includes('\0')) {
        return { error: `Waypoint #${index + 1}: description is invalid.` };
      }
      const trimmed = item.description.trim();
      if (trimmed.length > MAX_WAYPOINT_DESCRIPTION_LENGTH) {
        return {
          error: `Waypoint #${index + 1}: description must be ${MAX_WAYPOINT_DESCRIPTION_LENGTH} characters or fewer.`,
        };
      }
      description = trimmed || null;
    }

    const kind = item.kind === undefined ? 'waypoint' : item.kind;
    if (typeof kind !== 'string' || !WAYPOINT_KINDS.includes(kind)) {
      return { error: `Waypoint #${index + 1}: choose a valid waypoint category.` };
    }

    if (!isValidCoordinate(item.lng, 180) || !isValidCoordinate(item.lat, 90)) {
      return { error: `Waypoint #${index + 1}: invalid map coordinates.` };
    }

    let elevationM = null;
    if (item.elevationM !== undefined && item.elevationM !== null) {
      if (typeof item.elevationM !== 'number' || !Number.isFinite(item.elevationM)) {
        return { error: `Waypoint #${index + 1}: invalid elevation.` };
      }
      elevationM = Math.round(item.elevationM);
    }

    waypoints.push({
      name,
      description,
      kind,
      lng: item.lng,
      lat: item.lat,
      elevationM,
      position: index,
    });
  }

  return { waypoints };
}

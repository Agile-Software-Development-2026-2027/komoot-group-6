function extractSegments(geometry) {
  if (!geometry) return [];
  if (geometry.type === 'LineString' && Array.isArray(geometry.coordinates)) {
    return [geometry.coordinates];
  }
  if (geometry.type === 'MultiLineString' && Array.isArray(geometry.coordinates)) {
    return geometry.coordinates;
  }
  return [];
}

function validPoint(point) {
  return Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]);
}

function projectOntoSegment(lng, lat, a, b, cosLat) {
  const ax = a[0] * cosLat;
  const ay = a[1];
  const bx = b[0] * cosLat;
  const by = b[1];
  const px = lng * cosLat;
  const py = lat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));

  const projX = ax + t * dx;
  const projY = ay + t * dy;
  const distSq = (px - projX) ** 2 + (py - projY) ** 2;

  const snappedLng = a[0] + t * (b[0] - a[0]);
  const snappedLat = a[1] + t * (b[1] - a[1]);
  const hasEle = Number.isFinite(a[2]) && Number.isFinite(b[2]);
  const elevationM = hasEle ? Math.round(a[2] + t * (b[2] - a[2])) : null;

  return { lng: snappedLng, lat: snappedLat, elevationM, distSq };
}

/**
 * Snaps an arbitrary { lng, lat } coordinate onto the closest point along the
 * trail's LineString / MultiLineString segments. Returns null if the geometry
 * has no valid coordinates.
 */
export function snapPointToRoute(geometry, target) {
  if (!target || !Number.isFinite(target.lng) || !Number.isFinite(target.lat)) return null;
  const segments = extractSegments(geometry);
  if (!segments.length) return null;

  const cosLat = Math.max(0.01, Math.cos((target.lat * Math.PI) / 180));
  let best = null;

  for (const segment of segments) {
    if (!Array.isArray(segment) || segment.length === 0) continue;

    if (segment.length === 1 && validPoint(segment[0])) {
      const p = segment[0];
      const distSq = ((target.lng - p[0]) * cosLat) ** 2 + (target.lat - p[1]) ** 2;
      if (!best || distSq < best.distSq) {
        best = {
          lng: p[0],
          lat: p[1],
          elevationM: Number.isFinite(p[2]) ? Math.round(p[2]) : null,
          distSq,
        };
      }
      continue;
    }

    for (let i = 0; i < segment.length - 1; i += 1) {
      const a = segment[i];
      const b = segment[i + 1];
      if (!validPoint(a) || !validPoint(b)) continue;
      const candidate = projectOntoSegment(target.lng, target.lat, a, b, cosLat);
      if (!best || candidate.distSq < best.distSq) {
        best = candidate;
      }
    }
  }

  if (!best) return null;
  return {
    lng: Number(best.lng.toFixed(6)),
    lat: Number(best.lat.toFixed(6)),
    elevationM: best.elevationM,
  };
}

/**
 * Picks a point along the trail for the next draft waypoint, preferring an
 * open spot away from already-placed waypoints so pins don't overlap.
 */
export function pickNextRoutePoint(geometry, existingWaypoints = []) {
  const points = extractSegments(geometry).flat().filter(validPoint);
  if (!points.length) return null;

  const fractions = [0.5, 0.25, 0.75, 0.15, 0.85, 0.35, 0.65, 0.05, 0.95];
  const candidates = fractions.map((f) => points[Math.min(points.length - 1, Math.floor((points.length - 1) * f))]);

  let chosen = candidates[0];
  if (existingWaypoints.length > 0) {
    let bestMinDist = -1;
    for (const point of candidates) {
      let minDist = Infinity;
      for (const wp of existingWaypoints) {
        if (!Number.isFinite(wp?.lng) || !Number.isFinite(wp?.lat)) continue;
        const d = (point[0] - wp.lng) ** 2 + (point[1] - wp.lat) ** 2;
        if (d < minDist) minDist = d;
      }
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        chosen = point;
      }
    }
  }

  return {
    lng: Number(chosen[0].toFixed(6)),
    lat: Number(chosen[1].toFixed(6)),
    elevationM: Number.isFinite(chosen[2]) ? Math.round(chosen[2]) : null,
  };
}

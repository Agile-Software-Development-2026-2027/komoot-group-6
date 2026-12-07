import turfDistance from '@turf/distance';

// Finestra (in secondi di escursione) su cui si calcola la velocità istantanea: smussa i salti tra punti vicini.
export const SPEED_WINDOW_SEC = 60;

function linesOf(geometry) {
  if (geometry?.type === 'LineString') return [geometry.coordinates];
  if (geometry?.type === 'MultiLineString') return geometry.coordinates;
  return [];
}

// Mezza finestra (in metri) su cui si calcola la pendenza: smussa il rumore della quota.
export const SLOPE_HALF_WINDOW_M = 25;

// Da geometria del trail + tempi cumulativi per punto (GET .../replay) a una timeline piatta:
// { samples: [{ lng, lat, ele, seg, t, distM }], durationSec, lengthM, hasElevation }.
// null se geometria e tempi non coincidono.
// Tra un segmento e l'altro la distanza non aumenta (il salto non è stato percorso).
export function buildReplayTimeline(geometry, times) {
  const lines = linesOf(geometry);
  const timeLines = geometry?.type === 'MultiLineString' ? times : [times];
  if (lines.length === 0 || !Array.isArray(timeLines) || timeLines.length !== lines.length) return null;

  const samples = [];
  let distM = 0;
  for (let s = 0; s < lines.length; s += 1) {
    const coords = lines[s];
    const segTimes = timeLines[s];
    if (!Array.isArray(segTimes) || segTimes.length !== coords.length) return null;
    coords.forEach(([lng, lat, ele], i) => {
      if (i > 0) distM += turfDistance(coords[i - 1], coords[i], { units: 'kilometers' }) * 1000;
      samples.push({ lng, lat, ele: Number.isFinite(ele) ? ele : null, seg: s, t: segTimes[i], distM });
    });
  }
  if (samples.length < 2) return null;

  const last = samples[samples.length - 1];
  // Alcuni trail demo hanno solo [lng, lat]: senza quota la pendenza non si può calcolare
  const hasElevation = samples.every((sample) => sample.ele !== null);
  return { samples, durationSec: last.t, lengthM: last.distM, hasElevation };
}

// Indice dell'ultimo campione con t <= time (ricerca binaria).
function indexAt(samples, time) {
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (samples[mid].t <= time) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function interpolate(samples, time) {
  const i = indexAt(samples, time);
  const a = samples[i];
  const b = samples[Math.min(i + 1, samples.length - 1)];
  const ratio = b.t > a.t ? Math.min(1, Math.max(0, (time - a.t) / (b.t - a.t))) : 0;
  return {
    lng: a.lng + (b.lng - a.lng) * ratio,
    lat: a.lat + (b.lat - a.lat) * ratio,
    distM: a.distM + (b.distM - a.distM) * ratio,
  };
}

// Posizione dopo "time" secondi di escursione: { lng, lat, distM, speedKmh, slopePct }.
export function sampleAt(timeline, time) {
  const { samples, durationSec } = timeline;
  const t = Math.min(durationSec, Math.max(0, time));
  const point = interpolate(samples, t);

  const from = Math.max(0, t - SPEED_WINDOW_SEC / 2);
  const to = Math.min(durationSec, t + SPEED_WINDOW_SEC / 2);
  const spanSec = to - from;
  const speedKmh = spanSec > 0
    ? ((interpolate(samples, to).distM - interpolate(samples, from).distM) / 1000) / (spanSec / 3600)
    : 0;

  return { ...point, speedKmh, slopePct: slopeAt(timeline, point.distM) };
}

// Quota alla distanza distM (interpolata), null se manca.
function elevationAt(samples, distM) {
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (samples[mid].distM <= distM) lo = mid;
    else hi = mid - 1;
  }
  const a = samples[lo];
  const b = samples[Math.min(lo + 1, samples.length - 1)];
  if (a.ele === null || b.ele === null) return null;
  const ratio = b.distM > a.distM ? Math.min(1, Math.max(0, (distM - a.distM) / (b.distM - a.distM))) : 0;
  return a.ele + (b.ele - a.ele) * ratio;
}

// Pendenza (%) attorno alla distanza distM, positiva in salita. 0 se la quota manca.
function slopeAt(timeline, distM) {
  const from = Math.max(0, distM - SLOPE_HALF_WINDOW_M);
  const to = Math.min(timeline.lengthM, distM + SLOPE_HALF_WINDOW_M);
  const eleFrom = elevationAt(timeline.samples, from);
  const eleTo = elevationAt(timeline.samples, to);
  if (to <= from || eleFrom === null || eleTo === null) return 0;
  return ((eleTo - eleFrom) / (to - from)) * 100;
}

// Tratti tra punti consecutivi, con velocità (km/h) e pendenza (%) a metà tratto:
// [{ from: [lng, lat], to: [lng, lat], t0, t1, speedKmh, slopePct }].
// Il salto tra due segmenti di un MultiLineString non è un tratto.
export function buildReplaySegments(timeline) {
  const { samples } = timeline;
  const segments = [];
  for (let i = 1; i < samples.length; i += 1) {
    const a = samples[i - 1];
    const b = samples[i];
    if (a.seg !== b.seg) continue;
    segments.push({
      from: [a.lng, a.lat],
      to: [b.lng, b.lat],
      t0: a.t,
      t1: b.t,
      speedKmh: sampleAt(timeline, (a.t + b.t) / 2).speedKmh,
      slopePct: slopeAt(timeline, (a.distM + b.distM) / 2),
    });
  }
  return segments;
}

// GeoJSON dei tratti già percorsi a "time": quelli finiti interi più il pezzo del tratto in corso
// fino a "point" (la posizione del marker). Ogni Feature ha speedKmh, slopePct e steepnessPct
// (pendenza senza segno) per il colore.
export function traveledSegments(segments, time, point) {
  const features = [];
  for (const segment of segments) {
    if (segment.t0 >= time) break;
    const end = segment.t1 <= time ? segment.to : [point.lng, point.lat];
    features.push({
      type: 'Feature',
      properties: {
        speedKmh: segment.speedKmh,
        slopePct: segment.slopePct,
        steepnessPct: Math.abs(segment.slopePct),
      },
      geometry: { type: 'LineString', coordinates: [segment.from, end] },
    });
  }
  return { type: 'FeatureCollection', features };
}

// Tempo trascorso: 3725 → "1:02:05", 125 → "2:05".
export function formatElapsed(seconds) {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

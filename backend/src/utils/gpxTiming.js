import { DEFAULT_HIKER_LEVEL } from '../config/hikingPace.js';
import { distanceM, estimateHikeTime } from './estimateHikeTime.js';

//return a list of {coords, times}
function collectSegments(gpxInput) {
  if (!gpxInput) return [];
  const features = gpxInput.type === 'FeatureCollection'
    ? (gpxInput.features ?? [])
    : [gpxInput];

  const segments = [];
  for (const feature of features) {
    const geom = feature?.geometry;
    if (!geom || !Array.isArray(geom.coordinates)) continue;
    const rawTimes = feature.properties?.coordinateProperties?.times;

    if (geom.type === 'LineString' && geom.coordinates.length >= 2) {
      segments.push({ coords: geom.coordinates, times: Array.isArray(rawTimes) ? rawTimes : null });
    } else if (geom.type === 'MultiLineString') {
      geom.coordinates.forEach((coords, i) => {
        if (Array.isArray(coords) && coords.length >= 2) {
          const segTimes = Array.isArray(rawTimes?.[i]) ? rawTimes[i] : null;
          segments.push({ coords, times: segTimes });
        }
      });
    }
  }
  return segments;
}


function cumulativeDistances(coords) {
  const distances = [0];
  for (let i = 1; i < coords.length; i += 1) {
    distances.push(distances[i - 1] + distanceM(coords[i - 1], coords[i]));
  }
  return distances;
}

// Fills missing timestamps strictly between two valid points (fromIdx < i < toIdx).
function interpolateGap(pointSec, cumulativeDist, fromIdx, toIdx) {
  const secA = pointSec[fromIdx];
  const secB = pointSec[toIdx];
  const spanDist = cumulativeDist[toIdx] - cumulativeDist[fromIdx];

  for (let i = fromIdx + 1; i < toIdx; i += 1) {
    const ratio = spanDist > 0
      ? (cumulativeDist[i] - cumulativeDist[fromIdx]) / spanDist
      : (i - fromIdx) / (toIdx - fromIdx);
    pointSec[i] = secA + ratio * (secB - secA);
  }
}

// Computes cumulative elapsed seconds per point for one segment using its real timestamps.
// Returns null if timestamps are missing, misaligned, out of order, or span <= 0 seconds.
function extractSegmentRealTimes(coords, rawTimes, startOffsetSec) {
  if (!Array.isArray(rawTimes) || rawTimes.length !== coords.length) return null;

  const parsedMs = rawTimes.map((t) => (typeof t === 'string' ? Date.parse(t) : Number.NaN));
  const validIdx = parsedMs
    .map((ms, i) => (Number.isFinite(ms) ? i : -1))
    .filter((i) => i >= 0);

  if (validIdx.length < 2) return null;

  // Reject timestamps that go backwards in time
  const isInOrder = validIdx.every((idx, k) => k === 0 || parsedMs[idx] >= parsedMs[validIdx[k - 1]]);
  if (!isInOrder) return null;

  const firstIdx = validIdx[0];
  const lastIdx = validIdx[validIdx.length - 1];
  const spanSec = (parsedMs[lastIdx] - parsedMs[firstIdx]) / 1000;
  if (spanSec <= 0) return null;

  const cumulativeDist = cumulativeDistances(coords);
  const pointSec = new Array(coords.length);

  // Fill leading points before first valid timestamp, and trailing points after the last
  pointSec.fill(startOffsetSec, 0, firstIdx + 1);
  pointSec.fill(startOffsetSec + spanSec, lastIdx + 1);

  for (const idx of validIdx) {
    pointSec[idx] = startOffsetSec + (parsedMs[idx] - parsedMs[firstIdx]) / 1000;
  }
  for (let k = 0; k < validIdx.length - 1; k += 1) {
    interpolateGap(pointSec, cumulativeDist, validIdx[k], validIdx[k + 1]);
  }

  return {
    times: pointSec.map((s) => Math.round(s)),
    elapsedSec: spanSec,
    lengthM: cumulativeDist[cumulativeDist.length - 1],
  };
}

/**
 * Extracts real timing from a parsed GPX Feature or FeatureCollection.
 * Falls back to estimateHikeTime(geometry, userLevel) if timestamps are missing or invalid.
 */
export function extractGpxTiming(gpxInput, userLevel = DEFAULT_HIKER_LEVEL) {
  const segments = collectSegments(gpxInput);
  if (segments.length === 0) return null;

  const isMulti = segments.length > 1;
  const geometry = isMulti
    ? { type: 'MultiLineString', coordinates: segments.map((s) => s.coords) }
    : { type: 'LineString', coordinates: segments[0].coords };

  let totalSec = 0;
  let totalLengthM = 0;
  let allValid = true;
  const timesBySegment = [];

  for (const { coords, times } of segments) {
    const segResult = extractSegmentRealTimes(coords, times, totalSec);
    if (!segResult) {
      allValid = false;
      break;
    }
    totalSec += segResult.elapsedSec;
    totalLengthM += segResult.lengthM;
    timesBySegment.push(segResult.times);
  }

  if (!allValid || totalLengthM < 1 || totalSec < 1) {
    const estimated = estimateHikeTime(geometry, userLevel);
    return estimated ? { hasTime: false, ...estimated } : null;
  }

  const durationSec = Math.max(1, Math.round(totalSec));
  const durationMin = Math.max(1, Math.round(durationSec / 60));
  const avgSpeedKmh = Number(((totalLengthM / 1000) / (durationSec / 3600)).toFixed(2));

  return {
    hasTime: true,
    durationSec,
    durationMin,
    avgSpeedKmh,
    isEstimated: false,
    timesGeojson: {
      type: isMulti ? 'MultiLineString' : 'LineString',
      times: isMulti ? timesBySegment : timesBySegment[0],
    },
  };
}

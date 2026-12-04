import {
  CLIMB_SPEED_MH,
  DEFAULT_HIKER_LEVEL,
  DESCEND_SPEED_MH,
  FLAT_SPEED_KMH,
  paceMultiplierForLevel,
} from '../config/hikingPace.js';

const EARTH_RADIUS_M = 6371008.8;

function radians(degrees) {
  return degrees * Math.PI / 180;
}

// Calculate horizontal distance in meters
export function distanceM([lngA, latA], [lngB, latB]) {
  const haversine = Math.sin(radians(latB - latA) / 2) ** 2
    + Math.cos(radians(latA)) * Math.cos(radians(latB)) * Math.sin(radians(lngB - lngA) / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

/**
 * Estimates horizontal distance (in meters) and travel duration (in seconds)
 * between two GPS points using the Swiss hiking formula.
 */
export function segmentSeconds(pointA, pointB, paceMultiplier){
    const distM = distanceM(pointA, pointB);

    //Calculate altitude difference when both points have elevation
    const hasEle = Number.isFinite(pointA[2]) && Number.isFinite(pointB[2]);
    const deltaEle = hasEle ? pointB[2] - pointA[2] : 0;

    // Estimate travel time on flat terrain (in hours)
    const flatHours = distM / 1000 / FLAT_SPEED_KMH;

    // Estimate vertical travel time based on ascent or descent speed
    let verticalHours = 0;
    if (deltaEle > 0) verticalHours = deltaEle / CLIMB_SPEED_MH;
    else if (deltaEle <0) verticalHours = -deltaEle / DESCEND_SPEED_MH;

    // Combine horizontal and vertical effort (100% of dominant effort + 50% of secondary)
    const baseHours = Math.max(flatHours, verticalHours) + Math.min(flatHours, verticalHours) / 2;

    // Convert hours to seconds and adjust for the user's pace multiplier
    return { distM, sec: (baseHours * 3600) / paceMultiplier };
}

function linesOf(geometry) {
  if (!geometry || !Array.isArray(geometry.coordinates)) return [];
  if (geometry.type === 'LineString') return [geometry.coordinates];
  if (geometry.type === 'MultiLineString') return geometry.coordinates;
  return [];
}

/**
 * Estimates total duration, average speed, and point-by-point cumulative times (in seconds)
 * for a GeoJSON LineString or MultiLineString, scaled by the hiker's level (0..5).
 */
export function estimateHikeTime(geometry, userLevel = DEFAULT_HIKER_LEVEL) {
  const paceMultiplier = paceMultiplierForLevel(userLevel);
  const lines = linesOf(geometry).filter((line) => Array.isArray(line) && line.length >= 2);
  if (lines.length === 0) return null;

  let totalLengthM = 0;
  let elapsedSec = 0;
  const timesBySegment = [];

  for (const line of lines) {
    // Each segment resumes from the previous elapsed time without counting gaps between segments
    const segTimes = [Math.round(elapsedSec)];
    for (let i = 1; i < line.length; i += 1) {
      const { distM, sec } = segmentSeconds(line[i - 1], line[i], paceMultiplier);
      totalLengthM += distM;
      elapsedSec += sec;
      segTimes.push(Math.round(elapsedSec));
    }
    timesBySegment.push(segTimes);
  }

  if (totalLengthM < 1) return null;

  const durationSec = Math.max(1, Math.round(elapsedSec));
  const durationMin = Math.max(1, Math.round(durationSec / 60));
  const avgSpeedKmh = Number(((totalLengthM / 1000) / (durationSec / 3600)).toFixed(2));
  const isMulti = geometry.type === 'MultiLineString';

  return {
    durationSec,
    durationMin,
    avgSpeedKmh,
    isEstimated: true,
    timesGeojson: {
      type: isMulti ? 'MultiLineString' : 'LineString',
      times: isMulti ? timesBySegment : timesBySegment[0],
    },
  };
}
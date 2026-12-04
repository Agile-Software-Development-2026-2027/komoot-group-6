import { describe, it, expect } from 'vitest';
import { estimateHikeTime } from '../src/utils/estimateHikeTime.js';
import { LEVEL_PACE_MULTIPLIERS } from '../src/config/hikingPace.js';

// ~2.22 km flat north-south line at 100 m elevation
const FLAT_LINE = {
  type: 'LineString',
  coordinates: [
    [16.20, 39.30, 100],
    [16.20, 39.31, 100],
    [16.20, 39.32, 100],
  ],
};

// Same horizontal path, climbing 300 m total
const UPHILL_LINE = {
  type: 'LineString',
  coordinates: [
    [16.20, 39.30, 100],
    [16.20, 39.31, 250],
    [16.20, 39.32, 400],
  ],
};

// Same horizontal path, descending 300 m total
const DOWNHILL_LINE = {
  type: 'LineString',
  coordinates: [
    [16.20, 39.30, 400],
    [16.20, 39.31, 250],
    [16.20, 39.32, 100],
  ],
};

describe('estimateHikeTime', () => {
  it('estimates duration, speed, and cumulative times on a flat LineString at default level 3', () => {
    const result = estimateHikeTime(FLAT_LINE);

    expect(result).not.toBeNull();
    expect(result.isEstimated).toBe(true);
    expect(result.avgSpeedKmh).toBeCloseTo(4.0, 1);
    expect(result.durationMin).toBe(Math.max(1, Math.round(result.durationSec / 60)));
    expect(result.timesGeojson.type).toBe('LineString');
    expect(result.timesGeojson.times).toHaveLength(3);
    expect(result.timesGeojson.times[0]).toBe(0);
    expect(result.timesGeojson.times[1]).toBeGreaterThan(0);
    expect(result.timesGeojson.times[2]).toBe(result.durationSec);
  });

  it('scales duration monotonically across user levels 0..5 and caps levels above 5', () => {
    const byLevel = LEVEL_PACE_MULTIPLIERS.map((_, level) => estimateHikeTime(UPHILL_LINE, level));

    // Default level matches level 3 (neutral 1.00x)
    expect(estimateHikeTime(UPHILL_LINE)).toEqual(byLevel[3]);

    // Higher levels are faster (strictly lower durationSec)
    for (let level = 1; level < byLevel.length; level += 1) {
      expect(byLevel[level].durationSec).toBeLessThan(byLevel[level - 1].durationSec);
      expect(byLevel[level].avgSpeedKmh).toBeGreaterThan(byLevel[level - 1].avgSpeedKmh);
    }

    // Levels above the highest defined level cap to level 5
    expect(estimateHikeTime(UPHILL_LINE, 8)).toEqual(byLevel[5]);
  });

  it.each([-1, 1.5, null, '3', Number.NaN])('throws on invalid userLevel (%j)', (badLevel) => {
    expect(() => estimateHikeTime(FLAT_LINE, badLevel)).toThrow(/Level must be a whole number/);
  });

  it('accounts for slope: uphill takes longer than downhill, and both take longer than flat', () => {
    const flat = estimateHikeTime(FLAT_LINE, 3);
    const downhill = estimateHikeTime(DOWNHILL_LINE, 3);
    const uphill = estimateHikeTime(UPHILL_LINE, 3);

    expect(downhill.durationSec).toBeGreaterThan(flat.durationSec);
    expect(uphill.durationSec).toBeGreaterThan(downhill.durationSec);
  });

  it('handles coordinates without elevation as flat terrain', () => {
    const noElevation = {
      type: 'LineString',
      coordinates: FLAT_LINE.coordinates.map(([lng, lat]) => [lng, lat]),
    };

    expect(estimateHikeTime(noElevation, 3)).toEqual(estimateHikeTime(FLAT_LINE, 3));
  });

  it('handles MultiLineString without counting gaps between separate segments', () => {
    const multi = {
      type: 'MultiLineString',
      coordinates: [
        [
          [16.20, 39.30, 100],
          [16.20, 39.31, 100],
        ],
        // Far away segment: gap between 39.31 and 40.00 must NOT add time
        [
          [16.20, 40.00, 100],
          [16.20, 40.01, 100],
        ],
      ],
    };

    const result = estimateHikeTime(multi, 3);
    const singleSeg = estimateHikeTime({ type: 'LineString', coordinates: multi.coordinates[0] }, 3);

    expect(result.timesGeojson.type).toBe('MultiLineString');
    expect(result.timesGeojson.times).toHaveLength(2);
    expect(result.timesGeojson.times[0][0]).toBe(0);
    // Second segment starts right at the elapsed time of the first segment
    expect(result.timesGeojson.times[1][0]).toBe(result.timesGeojson.times[0][1]);
    // Total duration is ~2x a single segment, not inflated by the ~76 km gap
    expect(result.durationSec).toBeCloseTo(singleSeg.durationSec * 2, -1);
  });

  it.each([
    null,
    undefined,
    { type: 'Point', coordinates: [16.20, 39.30] },
    { type: 'LineString', coordinates: [[16.20, 39.30]] },
    { type: 'LineString', coordinates: [[16.20, 39.30], [16.20, 39.30]] },
  ])('returns null for empty, unsupported, or zero-length geometry (%j)', (badGeom) => {
    expect(estimateHikeTime(badGeom)).toBeNull();
  });
});

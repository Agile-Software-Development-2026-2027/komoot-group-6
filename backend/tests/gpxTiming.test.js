import { describe, it, expect } from 'vitest';
import { parseGpx } from '../src/utils/parseGpx.js';
import { extractGpxTiming } from '../src/utils/gpxTiming.js';
import { estimateHikeTime } from '../src/utils/estimateHikeTime.js';
import { describeGpxTrail } from '../src/utils/gpxTrailStats.js';

function gpxFile(content) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="tests" xmlns="http://www.topografix.com/GPX/1/1">
${content}
</gpx>`;
}

const VALID_TIMED_GPX = gpxFile(`
  <trk><trkseg>
    <trkpt lat="39.30" lon="16.20"><ele>100</ele><time>2026-10-12T09:00:00Z</time></trkpt>
    <trkpt lat="39.31" lon="16.20"><ele>150</ele><time>2026-10-12T09:15:00Z</time></trkpt>
    <trkpt lat="39.32" lon="16.20"><ele>200</ele><time>2026-10-12T09:30:00Z</time></trkpt>
  </trkseg></trk>`);

describe('extractGpxTiming', () => {
  it('extracts real duration, average speed, and point times from a timed LineString GPX', () => {
    const parsed = parseGpx(VALID_TIMED_GPX);
    const result = extractGpxTiming(parsed);

    expect(result).not.toBeNull();
    expect(result.hasTime).toBe(true);
    expect(result.isEstimated).toBe(false);
    expect(result.durationSec).toBe(1800);
    expect(result.durationMin).toBe(30);
    // ~2.224 km in 0.5 hours -> ~4.45 km/h
    expect(result.avgSpeedKmh).toBeCloseTo(4.45, 1);
    expect(result.timesGeojson).toEqual({
      type: 'LineString',
      times: [0, 900, 1800],
    });
  });

  it('accepts either a FeatureCollection or a single Feature', () => {
    const parsed = parseGpx(VALID_TIMED_GPX);
    expect(extractGpxTiming(parsed.features[0])).toEqual(extractGpxTiming(parsed));
  });

  it('interpolates a missing middle timestamp using cumulative distance', () => {
    const parsed = parseGpx(gpxFile(`
      <trk><trkseg>
        <trkpt lat="39.30" lon="16.20"><time>2026-10-12T09:00:00Z</time></trkpt>
        <trkpt lat="39.31" lon="16.20"/>
        <trkpt lat="39.32" lon="16.20"><time>2026-10-12T09:10:00Z</time></trkpt>
      </trkseg></trk>`));

    const result = extractGpxTiming(parsed);

    expect(result.hasTime).toBe(true);
    expect(result.isEstimated).toBe(false);
    expect(result.durationSec).toBe(600);
    expect(result.timesGeojson.times).toEqual([0, 300, 600]);
  });

  it('ignores pauses between separate <trkseg> segments in a MultiLineString', () => {
    const parsed = parseGpx(gpxFile(`
      <trk>
        <trkseg>
          <trkpt lat="39.30" lon="16.20"><time>2026-10-12T09:00:00Z</time></trkpt>
          <trkpt lat="39.31" lon="16.20"><time>2026-10-12T09:15:00Z</time></trkpt>
        </trkseg>
        <trkseg>
          <trkpt lat="39.31" lon="16.20"><time>2026-10-12T11:15:00Z</time></trkpt>
          <trkpt lat="39.32" lon="16.20"><time>2026-10-12T11:30:00Z</time></trkpt>
        </trkseg>
      </trk>`));

    const result = extractGpxTiming(parsed);

    expect(result.hasTime).toBe(true);
    expect(result.isEstimated).toBe(false);
    // 15 min + 15 min = 30 min (the 2-hour break between segments is ignored)
    expect(result.durationSec).toBe(1800);
    expect(result.durationMin).toBe(30);
    expect(result.timesGeojson).toEqual({
      type: 'MultiLineString',
      times: [[0, 900], [900, 1800]],
    });
  });

  it('falls back to estimateHikeTime scaled by userLevel when <time> is missing', () => {
    const parsed = parseGpx(gpxFile(`
      <trk><trkseg>
        <trkpt lat="39.30" lon="16.20"><ele>100</ele></trkpt>
        <trkpt lat="39.31" lon="16.20"><ele>250</ele></trkpt>
      </trkseg></trk>`));

    const slow = extractGpxTiming(parsed, 0);
    const fast = extractGpxTiming(parsed, 5);
    const expectedSlow = estimateHikeTime(parsed.features[0].geometry, 0);

    expect(slow).toEqual({ hasTime: false, ...expectedSlow });
    expect(slow.isEstimated).toBe(true);
    expect(fast.durationSec).toBeLessThan(slow.durationSec);
  });

  it('falls back to estimateHikeTime when timestamps go backwards, have zero span, or are invalid', () => {
    const backwards = parseGpx(gpxFile(`
      <trk><trkseg>
        <trkpt lat="39.30" lon="16.20"><time>2026-10-12T09:10:00Z</time></trkpt>
        <trkpt lat="39.31" lon="16.20"><time>2026-10-12T09:05:00Z</time></trkpt>
      </trkseg></trk>`));

    const zeroSpan = parseGpx(gpxFile(`
      <trk><trkseg>
        <trkpt lat="39.30" lon="16.20"><time>2026-10-12T09:00:00Z</time></trkpt>
        <trkpt lat="39.31" lon="16.20"><time>2026-10-12T09:00:00Z</time></trkpt>
      </trkseg></trk>`));

    const invalidText = parseGpx(gpxFile(`
      <trk><trkseg>
        <trkpt lat="39.30" lon="16.20"><time>bad-date</time></trkpt>
        <trkpt lat="39.31" lon="16.20"><time>still-bad</time></trkpt>
      </trkseg></trk>`));

    for (const parsed of [backwards, zeroSpan, invalidText]) {
      const result = extractGpxTiming(parsed, 3);
      expect(result.hasTime).toBe(false);
      expect(result.isEstimated).toBe(true);
    }
  });

  it('falls back to estimateHikeTime if one segment in a MultiLineString has no timestamps', () => {
    const parsed = parseGpx(gpxFile(`
      <trk>
        <trkseg>
          <trkpt lat="39.30" lon="16.20"/>
          <trkpt lat="39.31" lon="16.20"/>
        </trkseg>
        <trkseg>
          <trkpt lat="39.31" lon="16.20"><time>2026-10-12T10:00:00Z</time></trkpt>
          <trkpt lat="39.32" lon="16.20"><time>2026-10-12T10:15:00Z</time></trkpt>
        </trkseg>
      </trk>`));

    const result = extractGpxTiming(parsed, 3);
    expect(result.hasTime).toBe(false);
    expect(result.isEstimated).toBe(true);
  });

  it('returns null for empty or invalid input', () => {
    expect(extractGpxTiming(null)).toBeNull();
    expect(extractGpxTiming({ type: 'FeatureCollection', features: [] })).toBeNull();
  });

  it('keeps describeGpxTrail durationMin aligned with neutral level-3 estimateHikeTime', () => {
    const parsed = parseGpx(VALID_TIMED_GPX);
    const stats = describeGpxTrail(parsed);
    const neutralEstimate = estimateHikeTime(stats.geometry, 3);

    expect(stats.durationMin).toBe(neutralEstimate.durationMin);
  });
});

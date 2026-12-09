import { describe, expect, it } from 'vitest';
import {
  buildReplaySegments,
  buildReplayTimeline,
  formatElapsed,
  sampleAt,
  traveledSegments,
} from './replayTimeline.js';

// Due tratti uguali (~1.1 km ciascuno): il primo in 600 s, il secondo in 1200 s (più lento)
const LINE = { type: 'LineString', coordinates: [[16, 39], [16, 39.01], [16, 39.02]] };
const TIMES = [0, 600, 1800];

describe('buildReplayTimeline', () => {
  it('crea i campioni con tempo e distanza cumulativa', () => {
    const timeline = buildReplayTimeline(LINE, TIMES);
    expect(timeline.samples).toHaveLength(3);
    expect(timeline.durationSec).toBe(1800);
    expect(timeline.lengthM).toBeGreaterThan(2200);
    expect(timeline.lengthM).toBeLessThan(2250);
  });

  it('restituisce null se tempi e punti non coincidono', () => {
    expect(buildReplayTimeline(LINE, [0, 10])).toBeNull();
    expect(buildReplayTimeline(null, TIMES)).toBeNull();
  });

  it('nei MultiLineString non conta il salto tra segmenti', () => {
    const multi = {
      type: 'MultiLineString',
      coordinates: [[[16, 39], [16, 39.01]], [[17, 39], [17, 39.01]]],
    };
    const timeline = buildReplayTimeline(multi, [[0, 600], [600, 1200]]);
    const single = buildReplayTimeline({ type: 'LineString', coordinates: multi.coordinates[0] }, [0, 600]);
    expect(timeline.lengthM).toBeCloseTo(single.lengthM * 2, 3);
  });
});

describe('sampleAt', () => {
  const timeline = buildReplayTimeline(LINE, TIMES);

  it('interpola la posizione tra due punti', () => {
    const point = sampleAt(timeline, 300);
    expect(point.lng).toBe(16);
    expect(point.lat).toBeCloseTo(39.005, 6);
  });

  it('limita il tempo tra inizio e fine', () => {
    expect(sampleAt(timeline, -10).lat).toBe(39);
    expect(sampleAt(timeline, 99999).lat).toBe(39.02);
  });

  it('la velocità riflette il passo: più lenta nel secondo tratto', () => {
    const fast = sampleAt(timeline, 300).speedKmh;
    const slow = sampleAt(timeline, 1200).speedKmh;
    expect(fast).toBeCloseTo(6.67, 1);
    expect(slow).toBeCloseTo(3.34, 1);
  });
});

it('formatElapsed', () => {
  expect(formatElapsed(125)).toBe('2:05');
  expect(formatElapsed(3725)).toBe('1:02:05');
});

describe('buildReplaySegments / traveledSegments', () => {
  // Primo tratto in piano e veloce, secondo in salita (100 m su ~1.1 km) e lento
  const timeline = buildReplayTimeline(
    { type: 'LineString', coordinates: [[16, 39, 100], [16, 39.01, 100], [16, 39.02, 200]] },
    [0, 600, 1800],
  );
  const segments = buildReplaySegments(timeline);

  it('calcola velocità e pendenza di ogni tratto', () => {
    expect(segments).toHaveLength(2);
    expect(segments[0].speedKmh).toBeGreaterThan(segments[1].speedKmh);
    expect(segments[0].slopePct).toBeCloseTo(0, 1);
    expect(segments[1].slopePct).toBeCloseTo(9, 0);
  });

  it('salta il passaggio tra i segmenti di un MultiLineString', () => {
    const multi = buildReplayTimeline(
      { type: 'MultiLineString', coordinates: [[[16, 39], [16, 39.01]], [[17, 39], [17, 39.01]]] },
      [[0, 600], [600, 1200]],
    );
    expect(buildReplaySegments(multi)).toHaveLength(2);
  });

  it('restituisce solo i tratti percorsi, l\'ultimo tagliato al marker', () => {
    expect(traveledSegments(segments, 0, sampleAt(timeline, 0)).features).toHaveLength(0);

    const point = sampleAt(timeline, 1200);
    const { features } = traveledSegments(segments, 1200, point);
    expect(features).toHaveLength(2);
    expect(features[1].geometry.coordinates[1]).toEqual([point.lng, point.lat]);
    expect(features[1].properties.slopePct).toBeCloseTo(9, 0);
  });
});

it('sampleAt restituisce anche la pendenza (positiva in salita) e i tratti la ripidità senza segno', () => {
  const downhill = buildReplayTimeline(
    { type: 'LineString', coordinates: [[16, 39, 300], [16, 39.01, 200], [16, 39.02, 100]] },
    [0, 600, 1200],
  );
  expect(sampleAt(downhill, 600).slopePct).toBeCloseTo(-9, 0);
  const segments = buildReplaySegments(downhill);
  const { features } = traveledSegments(segments, 1200, sampleAt(downhill, 1200));
  expect(features[0].properties.steepnessPct).toBeCloseTo(9, 0);
});

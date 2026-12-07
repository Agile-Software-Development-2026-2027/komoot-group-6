import { expect, it } from 'vitest';
import { legendGradient, lineColorExpression, REPLAY_COLOR_MODES } from './replayColors.js';

// 21 tratti con velocità da 1 a 3 km/h e pendenze da -10% a +10%
const segments = Array.from({ length: 21 }, (_, i) => ({ speedKmh: 1 + i * 0.1, slopePct: -10 + i }));

it('la scala della velocità va dal tratto più lento al più veloce dell\'escursione', () => {
  const stops = REPLAY_COLOR_MODES.speed.buildStops(segments);
  expect(stops[0][0]).toBeCloseTo(1.1, 5);
  expect(stops[stops.length - 1][0]).toBeCloseTo(2.9, 5);
  expect(stops[0][1]).toBe('#d73027');
  expect(stops[stops.length - 1][1]).toBe('#1a9850');
});

it('la scala della pendenza è fissa: verde in piano, rosso dal 20%, uguale per ogni percorso', () => {
  const { slope } = REPLAY_COLOR_MODES;
  const stops = slope.buildStops(segments);
  expect(slope.property).toBe('steepnessPct');
  expect(stops).toEqual(slope.buildStops([{ slopePct: 40 }]));
  expect(stops[0]).toEqual([0, '#1a9850']);
  expect(stops.find(([value]) => value === 20)[1]).toBe('#e53935');
  expect(slope.legend(stops)).toEqual(['0%', '30%+']);
});

it('la scala della velocità ha un\'ampiezza minima per i percorsi uniformi', () => {
  const flat = [{ speedKmh: 4 }, { speedKmh: 4 }];
  const speed = REPLAY_COLOR_MODES.speed.buildStops(flat);
  expect(speed[speed.length - 1][0] - speed[0][0]).toBeCloseTo(0.5, 5);
  expect(REPLAY_COLOR_MODES.speed.legend(speed)).toEqual(['4.0 km/h', '4.5 km/h']);
});

it('espressione MapLibre e sfumatura della legenda', () => {
  const stops = [[0, '#000'], [10, '#fff']];
  expect(lineColorExpression('speedKmh', stops))
    .toEqual(['interpolate', ['linear'], ['get', 'speedKmh'], 0, '#000', 10, '#fff']);
  expect(legendGradient(stops)).toBe('linear-gradient(to right, #000 0%, #fff 100%)');
});

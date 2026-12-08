// MapLibre non gira nei test: react-map-gl è sostituito da componenti semplici
// e requestAnimationFrame è comandato a mano per far avanzare l'animazione.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { buildReplayTimeline } from '../../utils/replayTimeline.js';
import HikeReplay from './HikeReplay.jsx';
import { REPLAY_SECONDS } from './useReplayClock.js';

const map = { jumpTo: vi.fn(), getZoom: () => 12 };
// Ultimi dati e ultimo layer passati alla linea colorata
const drawn = vi.hoisted(() => ({ data: null, layer: null }));
vi.mock('react-map-gl/maplibre', () => ({
  useMap: () => ({ current: map }),
  Marker: ({ longitude, latitude, children }) => (
    <div data-testid="marker" data-position={`${longitude},${latitude}`}>{children}</div>
  ),
  Source: ({ data, children }) => {
    drawn.data = data;
    return <>{children}</>;
  },
  Layer: (props) => {
    drawn.layer = props;
    return null;
  },
}));
vi.mock('../../map/useFirstLabelLayerId.js', () => ({ useFirstLabelLayerId: () => 'labels' }));

const timeline = buildReplayTimeline(
  { type: 'LineString', coordinates: [[16, 39], [16, 39.01], [16, 39.02]] },
  [0, 600, 1800],
);
// Lo stesso percorso con la quota: piano, poi salita
const withElevation = buildReplayTimeline(
  { type: 'LineString', coordinates: [[16, 39, 100], [16, 39.01, 100], [16, 39.02, 200]] },
  [0, 600, 1800],
);

let frames = [];
beforeEach(() => {
  frames = [];
  vi.stubGlobal('requestAnimationFrame', (cb) => frames.push(cb));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  map.jumpTo.mockClear();
});

// Esegue il prossimo frame al tempo "ms" (dall'inizio dell'animazione)
function frameAt(ms) {
  const cb = frames.shift();
  act(() => cb(ms));
}

it('muove il marker, segue con la camera e aggiorna le info live', () => {
  const onEnd = vi.fn();
  const { container } = render(<HikeReplay timeline={timeline} hiker="alba_trek" onEnd={onEnd} />);
  expect(screen.getByRole('region', { name: "Replay of alba_trek's hike" }).textContent).toContain('@alba_trek');
  // Si aggiorna a ogni frame: non deve essere una live region (lo screen reader leggerebbe di continuo)
  expect(container.querySelector('[role="status"], [aria-live]')).toBeNull();

  frameAt(0);
  // metà dell'animazione = 900 s di escursione
  frameAt((REPLAY_SECONDS * 1000) / 2);

  expect(screen.getByText('15:00')).toBeTruthy();
  const [, lat] = screen.getByTestId('marker').dataset.position.split(',').map(Number);
  expect(lat).toBeCloseTo(39.0125, 4);
  expect(map.jumpTo).toHaveBeenLastCalledWith({ center: [16, lat], zoom: 14 });
  expect(onEnd).not.toHaveBeenCalled();

  frameAt(REPLAY_SECONDS * 1000);
  expect(onEnd).toHaveBeenCalledTimes(1);
  expect(screen.getByText('30:00')).toBeTruthy();
});

it('colora il tratto percorso per velocità e, a scelta, per pendenza', () => {
  render(<HikeReplay timeline={withElevation} hiker="alba_trek" onEnd={vi.fn()} />);
  frameAt(0);
  frameAt((REPLAY_SECONDS * 1000) / 2);
  expect(screen.getByText('↑ 9%')).toBeTruthy();

  // A metà: il primo tratto intero e un pezzo del secondo
  expect(drawn.data.features).toHaveLength(2);
  expect(drawn.layer.beforeId).toBe('labels');
  expect(drawn.layer.paint['line-color'][2]).toEqual(['get', 'speedKmh']);

  fireEvent.click(screen.getByRole('button', { name: 'Slope' }));
  expect(drawn.layer.paint['line-color'][2]).toEqual(['get', 'steepnessPct']);
  expect(screen.getByRole('button', { name: 'Slope' }).getAttribute('aria-pressed')).toBe('true');
});

it('senza quota disattiva la pendenza invece di mostrare 0%', () => {
  // timeline del test: coordinate solo [lng, lat]
  expect(timeline.hasElevation).toBe(false);
  render(<HikeReplay timeline={timeline} hiker="alba_trek" onEnd={vi.fn()} />);

  expect(screen.getByRole('button', { name: 'Slope' }).disabled).toBe(true);
  expect(screen.getByText('—')).toBeTruthy();
  expect(screen.getByText(/No elevation data for this trail/)).toBeTruthy();
});

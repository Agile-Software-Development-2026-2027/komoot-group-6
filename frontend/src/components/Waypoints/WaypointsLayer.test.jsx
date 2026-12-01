import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import WaypointsLayer from './WaypointsLayer.jsx';

vi.mock('react-map-gl/maplibre', () => ({
  Marker: ({ longitude, latitude, anchor, children }) => (
    <div data-testid="wp-marker" data-position={`${longitude},${latitude}`} data-anchor={anchor}>
      {children}
    </div>
  ),
  Popup: ({ longitude, latitude, anchor, onClose, children }) => (
    <div data-testid="wp-popup" data-position={`${longitude},${latitude}`} data-anchor={anchor}>
      <button type="button" onClick={onClose}>Close popup</button>
      {children}
    </div>
  ),
}));

afterEach(() => {
  cleanup();
});

const SAMPLE = [
  { id: 'w1', name: 'Rifugio Montenero', description: 'Acqua e panini', kind: 'hut', elevationM: 1420, lng: 16.21, lat: 39.31 },
  { id: 'w2', name: 'Lago Arvo', description: null, kind: 'lake', elevationM: null, lng: 16.25, lat: 39.35 },
  { id: 'w3', name: 'Legacy Start', description: null, kind: 'start', elevationM: null, lng: 16.20, lat: 39.30 },
  { id: 'w4', name: 'Legacy End', description: null, kind: 'end', elevationM: null, lng: 16.29, lat: 39.39 },
  { id: 'w5', name: 'Broken', description: null, kind: 'bar', elevationM: null, lng: null, lat: 39.30 },
];

describe('WaypointsLayer', () => {
  it('renders only user-added waypoint kinds with valid coordinates', () => {
    render(<WaypointsLayer waypoints={SAMPLE} />);

    const markers = screen.getAllByTestId('wp-marker');
    expect(markers).toHaveLength(2);
    expect(markers[0].dataset.anchor).toBe('bottom');
    expect(markers[0].dataset.position).toBe('16.21,39.31');
    expect(screen.getByRole('button', { name: 'Rifugio Montenero (Hut)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Lago Arvo (Lake)' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Legacy Start/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Legacy End/ })).toBeNull();
  });

  it('opens a right-anchored detail popup on click and closes on Escape or close button', () => {
    render(<WaypointsLayer waypoints={SAMPLE} />);

    fireEvent.click(screen.getByRole('button', { name: 'Rifugio Montenero (Hut)' }));
    const popup = screen.getByTestId('wp-popup');
    expect(popup.dataset.anchor).toBe('left');
    expect(screen.getByText('Rifugio Montenero')).toBeTruthy();
    expect(screen.getByText('Acqua e panini')).toBeTruthy();
    expect(screen.getByText('Hut')).toBeTruthy();
    expect(screen.getByText('1420 m')).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('wp-popup')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Lago Arvo (Lake)' }));
    expect(screen.getByText('Lago Arvo')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close popup' }));
    expect(screen.queryByTestId('wp-popup')).toBeNull();
  });

  it('renders nothing when waypoints list is empty', () => {
    const { container } = render(<WaypointsLayer waypoints={[]} />);
    expect(container.firstChild).toBeNull();
  });
});

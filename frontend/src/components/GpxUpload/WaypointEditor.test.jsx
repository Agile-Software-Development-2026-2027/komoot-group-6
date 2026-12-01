import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import WaypointEditor from './WaypointEditor.jsx';

vi.mock('./GpxWaypointMap.jsx', () => ({
  default: ({ waypoints, draftPoint, onMoveDraft, onMoveWaypoint }) => (
    <div data-testid="gpx-wp-map" data-count={waypoints.length}>
      {draftPoint && (
        <button
          type="button"
          onClick={() => onMoveDraft({ lng: 16.20, lat: 39.31, elevationM: 600 })}
        >
          Move draft
        </button>
      )}
      {waypoints.map((wp) => (
        <button
          key={wp.id}
          type="button"
          onClick={() => onMoveWaypoint(wp.id, { lng: 16.22, lat: 39.32, elevationM: 900 })}
        >
          Drag {wp.name}
        </button>
      ))}
    </div>
  ),
}));

const ROUTE = {
  type: 'Feature',
  properties: {},
  geometry: {
    type: 'LineString',
    coordinates: [
      [16.20, 39.30, 500],
      [16.20, 39.32, 700],
      [16.22, 39.32, 900],
    ],
  },
};

function Harness({ initial = [] }) {
  const [waypoints, setWaypoints] = useState(initial);
  return <WaypointEditor routeFeature={ROUTE} waypoints={waypoints} onChange={setWaypoints} />;
}

afterEach(() => {
  cleanup();
});

describe('WaypointEditor', () => {
  it('adds, moves, and removes waypoints with icon, name and description', () => {
    render(<Harness />);

    expect(screen.getByText('0 / 5')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Bar / Food' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move draft' }));
    fireEvent.change(screen.getByLabelText('Waypoint name'), { target: { value: 'Chiosco Pineta' } });
    fireEvent.change(screen.getByLabelText('Description (optional)'), { target: { value: 'Caffè e acqua' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add waypoint' }));

    expect(screen.getByText('1 / 5')).toBeTruthy();
    expect(screen.getByText('Chiosco Pineta')).toBeTruthy();
    expect(screen.getByText('Caffè e acqua')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Drag Chiosco Pineta' }));
    expect(screen.getByTestId('gpx-wp-map').dataset.count).toBe('1');

    fireEvent.click(screen.getByRole('button', { name: 'Remove waypoint Chiosco Pineta' }));
    expect(screen.getByText('0 / 5')).toBeTruthy();
    expect(screen.queryByText('Chiosco Pineta')).toBeNull();
  });

  it('enforces the maximum limit of 5 waypoints per trail', () => {
    const five = Array.from({ length: 5 }, (_, i) => ({
      id: `wp-${i}`,
      kind: 'water',
      name: `Fonte ${i + 1}`,
      description: '',
      lng: 16.2,
      lat: 39.3,
    }));
    render(<Harness initial={five} />);

    expect(screen.getByText('5 / 5')).toBeTruthy();
    expect(screen.getByText(/Maximum of 5 waypoints reached/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add waypoint' })).toBeNull();
  });

  it('edits an existing waypoint name, icon and description', () => {
    render(<Harness initial={[
      { id: 'wp-1', kind: 'water', name: 'Fonte Vecchia', description: 'Fresca', lng: 16.2, lat: 39.3 },
    ]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Edit waypoint Fonte Vecchia' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Hut' }));
    fireEvent.change(screen.getByLabelText('Waypoint name'), { target: { value: 'Rifugio Nuovo' } });
    fireEvent.change(screen.getByLabelText('Description (optional)'), { target: { value: 'Aperto in estate' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update waypoint' }));

    expect(screen.getByText('Rifugio Nuovo')).toBeTruthy();
    expect(screen.getByText('Aperto in estate')).toBeTruthy();
    expect(screen.queryByText('Fonte Vecchia')).toBeNull();
  });
});

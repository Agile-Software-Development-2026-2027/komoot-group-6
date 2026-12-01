import { describe, expect, it } from 'vitest';
import { pickNextRoutePoint, snapPointToRoute } from './snapToRoute.js';

const LINE = {
  type: 'LineString',
  coordinates: [
    [16.20, 39.30, 500],
    [16.20, 39.32, 700],
    [16.22, 39.32, 900],
  ],
};

describe('snapPointToRoute', () => {
  it('snaps an off-trail point onto the nearest segment and interpolates elevation', () => {
    const snapped = snapPointToRoute(LINE, { lng: 16.205, lat: 39.31 });
    expect(snapped).toEqual({ lng: 16.2, lat: 39.31, elevationM: 600 });
  });

  it('clamps points beyond the end of the route to the nearest endpoint', () => {
    const snapped = snapPointToRoute(LINE, { lng: 16.5, lat: 39.32 });
    expect(snapped).toEqual({ lng: 16.22, lat: 39.32, elevationM: 900 });
  });

  it('works with MultiLineString geometries without elevation', () => {
    const multi = {
      type: 'MultiLineString',
      coordinates: [
        [[16.1, 39.1], [16.1, 39.2]],
        [[16.3, 39.3], [16.3, 39.4]],
      ],
    };
    const snapped = snapPointToRoute(multi, { lng: 16.31, lat: 39.35 });
    expect(snapped).toEqual({ lng: 16.3, lat: 39.35, elevationM: null });
  });

  it('returns null when geometry or coordinates are invalid', () => {
    expect(snapPointToRoute(null, { lng: 16.2, lat: 39.3 })).toBeNull();
    expect(snapPointToRoute(LINE, { lng: Number.NaN, lat: 39.3 })).toBeNull();
  });
});

describe('pickNextRoutePoint', () => {
  it('picks a point on the route away from already-placed waypoints', () => {
    const first = pickNextRoutePoint(LINE, []);
    expect(first).toEqual({ lng: 16.2, lat: 39.32, elevationM: 700 });

    const second = pickNextRoutePoint(LINE, [first]);
    expect(second).not.toEqual(first);
    expect(Number.isFinite(second.lng)).toBe(true);
    expect(Number.isFinite(second.lat)).toBe(true);
  });
});

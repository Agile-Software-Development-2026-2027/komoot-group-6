import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/config/supabase.js', () => ({
  supabase: { rpc: vi.fn(), from: vi.fn() },
}));

import { MAX_WAYPOINTS_PER_TRAIL, WAYPOINT_KINDS } from '../src/config/gpx.config.js';
import {
  getTrailCheckpoints,
  saveTrailCheckpoints,
  toCheckpointRows,
} from '../src/services/checkpointsService.js';
import { parseWaypoints } from '../src/utils/validateWaypoints.js';

const TRAIL_ID = 'f4ef6996-f2e9-4462-9d86-a56d15cbaff2';

describe('parseWaypoints', () => {
  it('returns an empty list when waypoints are omitted', () => {
    expect(parseWaypoints(undefined)).toEqual({ waypoints: [] });
    expect(parseWaypoints(null)).toEqual({ waypoints: [] });
    expect(parseWaypoints('')).toEqual({ waypoints: [] });
  });

  it('parses and normalizes a valid JSON payload', () => {
    const raw = JSON.stringify([
      {
        name: '  Rifugio Montenero  ',
        description: '  Acqua e panini  ',
        kind: 'hut',
        lng: 16.21,
        lat: 39.32,
        elevationM: 1420.6,
      },
      {
        name: 'Fonte',
        description: '   ',
        lng: 16.22,
        lat: 39.33,
      },
    ]);

    expect(parseWaypoints(raw)).toEqual({
      waypoints: [
        {
          name: 'Rifugio Montenero',
          description: 'Acqua e panini',
          kind: 'hut',
          lng: 16.21,
          lat: 39.32,
          elevationM: 1421,
          position: 0,
        },
        {
          name: 'Fonte',
          description: null,
          kind: 'waypoint',
          lng: 16.22,
          lat: 39.33,
          elevationM: null,
          position: 1,
        },
      ],
    });
  });

  it('accepts all configured waypoint kinds up to the per-trail limit', () => {
    const sample = WAYPOINT_KINDS.slice(0, MAX_WAYPOINTS_PER_TRAIL).map((kind, index) => ({
      name: `Stop ${index + 1}`,
      kind,
      lng: 16.2 + index * 0.01,
      lat: 39.3,
    }));

    const result = parseWaypoints(sample);
    expect(result.error).toBeUndefined();
    expect(result.waypoints).toHaveLength(MAX_WAYPOINTS_PER_TRAIL);
  });

  it('rejects malformed JSON, non-arrays, and more than 5 waypoints', () => {
    expect(parseWaypoints('{bad json')).toHaveProperty('error');
    expect(parseWaypoints('{"name":"x"}')).toHaveProperty('error');

    const tooMany = Array.from({ length: MAX_WAYPOINTS_PER_TRAIL + 1 }, (_, i) => ({
      name: `Point ${i}`,
      kind: 'water',
      lng: 16.2,
      lat: 39.3,
    }));
    expect(parseWaypoints(JSON.stringify(tooMany))).toEqual({
      error: `You can add up to ${MAX_WAYPOINTS_PER_TRAIL} waypoints per trail.`,
    });
  });

  it.each([
    ['missing name', { kind: 'lake', lng: 16.2, lat: 39.3 }],
    ['name too long', { name: 'a'.repeat(81), kind: 'lake', lng: 16.2, lat: 39.3 }],
    ['description too long', { name: 'Lake', description: 'd'.repeat(501), kind: 'lake', lng: 16.2, lat: 39.3 }],
    ['unknown kind', { name: 'Spot', kind: 'airport', lng: 16.2, lat: 39.3 }],
    ['longitude out of range', { name: 'Spot', kind: 'viewpoint', lng: 181, lat: 39.3 }],
    ['latitude out of range', { name: 'Spot', kind: 'viewpoint', lng: 16.2, lat: -91 }],
    ['non-numeric coordinates', { name: 'Spot', kind: 'bar', lng: '16.2', lat: 39.3 }],
    ['invalid elevation', { name: 'Spot', kind: 'summit', lng: 16.2, lat: 39.3, elevationM: 'high' }],
  ])('rejects a waypoint with %s', (_, waypoint) => {
    expect(parseWaypoints([waypoint])).toHaveProperty('error');
  });
});

describe('checkpointsService', () => {
  it('formats checkpoint rows with PostGIS WKT points', () => {
    const rows = toCheckpointRows(TRAIL_ID, [
      { name: 'Belvedere', description: 'Vista mare', kind: 'viewpoint', lng: 16.25, lat: 39.35, elevationM: 900, position: 0 },
    ]);

    expect(rows).toEqual([
      {
        trail_id: TRAIL_ID,
        name: 'Belvedere',
        description: 'Vista mare',
        kind: 'viewpoint',
        position: 0,
        location: 'SRID=4326;POINT(16.25 39.35)',
        elevation_m: 900,
      },
    ]);
  });

  it('inserts waypoints and skips duplicates when skipIfPresent is enabled', async () => {
    const selectExisting = vi.fn();
    const insertSelect = vi.fn().mockResolvedValue({
      data: [{ id: 'cp-1', name: 'Lago', description: null, kind: 'lake', position: 0, elevation_m: null }],
      error: null,
    });
    const insert = vi.fn().mockReturnValue({ select: insertSelect });
    const db = {
      from: vi.fn().mockReturnValue({
        select: () => ({ eq: () => ({ limit: selectExisting }) }),
        insert,
      }),
    };

    const waypoints = [{ name: 'Lago', description: null, kind: 'lake', lng: 16.2, lat: 39.3, elevationM: null, position: 0 }];

    selectExisting.mockResolvedValueOnce({ data: [], error: null });
    const saved = await saveTrailCheckpoints(TRAIL_ID, waypoints, db, { skipIfPresent: true });
    expect(insert).toHaveBeenCalledTimes(1);
    expect(saved).toEqual([
      { id: 'cp-1', name: 'Lago', description: null, kind: 'lake', position: 0, elevationM: null, lng: 16.2, lat: 39.3 },
    ]);

    selectExisting.mockResolvedValueOnce({ data: [{ id: 'cp-1' }], error: null });
    const skipped = await saveTrailCheckpoints(TRAIL_ID, waypoints, db, { skipIfPresent: true });
    expect(insert).toHaveBeenCalledTimes(1);
    expect(skipped).toEqual([]);
  });

  it('reads waypoints via get_trail_checkpoints and falls back to [] when migration is pending', async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce({
        data: [
          { id: 'cp-1', name: 'Vetta', description: 'Croce di vetta', kind: 'summit', position: 0, elevation_m: 1928, lng: 16.4, lat: 39.3 },
        ],
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: { code: 'PGRST202', message: 'function not found' } })
      .mockResolvedValueOnce({ data: null, error: { code: '42883', message: 'undefined function' } });

    const db = { rpc };

    await expect(getTrailCheckpoints(TRAIL_ID, db)).resolves.toEqual([
      { id: 'cp-1', name: 'Vetta', description: 'Croce di vetta', kind: 'summit', position: 0, elevationM: 1928, lng: 16.4, lat: 39.3 },
    ]);
    expect(rpc).toHaveBeenCalledWith('get_trail_checkpoints', { p_trail_id: TRAIL_ID });
    await expect(getTrailCheckpoints(TRAIL_ID, db)).resolves.toEqual([]);
    await expect(getTrailCheckpoints(TRAIL_ID, db)).resolves.toEqual([]);
  });
});

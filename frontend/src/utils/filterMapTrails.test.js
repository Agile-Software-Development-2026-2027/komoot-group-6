import { describe, expect, it } from 'vitest';
import { filterMapTrails } from './filterMapTrails.js';

const data = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      id: '1',
      properties: {
        trailType: 'hiking',
        difficulty: 'T',
      },
    },
    {
      type: 'Feature',
      id: '2',
      properties: {
        trailType: 'alpine',
        difficulty: 'EE',
      },
    },
    {
      type: 'Feature',
      id: '3',
      properties: {
        trailType: 'trail_running',
        difficulty: 'E',
      },
    },
  ],
};

describe('filterMapTrails', () => {
  it('shows all trails when no filters are selected', () => {
    expect(filterMapTrails(data).features).toHaveLength(3);
  });

  it('filters by activity', () => {
    const result = filterMapTrails(data, {
      activities: ['alpine'],
    });

    expect(result.features.map((f) => f.id)).toEqual(['2']);
  });

  it('converts CAI difficulty values', () => {
    const result = filterMapTrails(data, {
      difficulties: ['easy'],
    });

    expect(result.features.map((f) => f.id)).toEqual(['1']);
  });

  it('combines activity and difficulty using AND', () => {
    const result = filterMapTrails(data, {
      activities: ['hiking'],
      difficulties: ['easy'],
    });

    expect(result.features.map((f) => f.id)).toEqual(['1']);
  });

  it('returns no results when the selected combinations do not match', () => {
    const result = filterMapTrails(data, {
      activities: ['hiking'],
      difficulties: ['hard'],
    });

    expect(result.features).toHaveLength(0);
  });

  it('does not mutate the original collection', () => {
    filterMapTrails(data, {
      activities: ['hiking'],
    });

    expect(data.features).toHaveLength(3);
  });
});
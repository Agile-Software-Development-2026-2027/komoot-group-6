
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
        difficulty: 'E',
      },
    },
    {
      type: 'Feature',
      id: '3',
      properties: {
        trailType: 'via_ferrata',
        difficulty: 'EE',
      },
    },
    {
      type: 'Feature',
      id: '4',
      properties: {
        trailType: 'hiking',
        difficulty: 'EEA',
      },
    },
    {
      type: 'Feature',
      id: '5',
      properties: {
        trailType: 'trail_running',
        difficulty: null,
      },
    },
    {
      type: 'Feature',
      id: '6',
      properties: {
        trailType: 'hiking',
      },
    },
  ],
};

describe('filterMapTrails', () => {
  it('shows all trails when no filters are selected', () => {
    expect(filterMapTrails(data).features).toHaveLength(6);
  });

  it.each([
    ['T', '1'],
    ['E', '2'],
    ['EE', '3'],
    ['EEA', '4'],
  ])(
    'filters by the original CAI difficulty %s',
    (difficulty, expectedId) => {
      const result = filterMapTrails(data, {
        difficulties: [difficulty],
      });

      expect(
        result.features.map((feature) => feature.id)
      ).toEqual([expectedId]);
    }
  );

  it('includes null and missing difficulty when Not graded is selected', () => {
    const result = filterMapTrails(data, {
      difficulties: [null],
    });

    expect(
      result.features.map((feature) => feature.id)
    ).toEqual(['5', '6']);
  });

  it('filters by activity', () => {
    const result = filterMapTrails(data, {
      activities: ['alpine'],
    });

    expect(
      result.features.map((feature) => feature.id)
    ).toEqual(['2']);
  });

  it('combines activity and difficulty using AND', () => {
    const result = filterMapTrails(data, {
      activities: ['hiking'],
      difficulties: ['EEA'],
    });

    expect(
      result.features.map((feature) => feature.id)
    ).toEqual(['4']);
  });

  it('returns no results when selected activity and difficulty do not match', () => {
    const result = filterMapTrails(data, {
      activities: ['hiking'],
      difficulties: ['EE'],
    });

    expect(result.features).toHaveLength(0);
  });

  it('supports multiple difficulty categories using OR', () => {
    const result = filterMapTrails(data, {
      difficulties: ['T', 'EEA', null],
    });

    expect(
      result.features.map((feature) => feature.id)
    ).toEqual(['1', '4', '5', '6']);
  });

  it('does not mutate the original collection', () => {
    filterMapTrails(data, {
      activities: ['hiking'],
    });

    expect(data.features).toHaveLength(6);
  });

  it('returns an invalid collection unchanged', () => {
    const invalid = {
      type: 'FeatureCollection',
    };

    expect(
      filterMapTrails(invalid, {
        difficulties: ['T'],
      })
    ).toBe(invalid);
  });
});

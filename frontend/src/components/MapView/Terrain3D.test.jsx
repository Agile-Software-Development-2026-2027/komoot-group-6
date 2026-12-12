
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  cleanup,
  render,
} from '@testing-library/react';

import Terrain3D from './Terrain3D.jsx';

import {
  TERRAIN_SOURCE_ID,
  MAP_3D_SETTINGS,
} from '../../config/map.config.js';

const map = vi.hoisted(() => ({
  instance: {
    getSource: vi.fn(),
    isSourceLoaded: vi.fn(),
    getStyle: vi.fn(),
    setTerrain: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
  },

  mapRef: {
    getMap: vi.fn(),
  },
}));

vi.mock('react-map-gl/maplibre', () => ({
  useMap: () => ({
    current: map.mapRef,
  }),

  Source: ({ id, type, url, tileSize, encoding }) => (
    <div
      data-testid="terrain-source"
      data-id={id}
      data-type={type}
      data-url={url}
      data-tile-size={tileSize}
      data-encoding={encoding}
    />
  ),
}));

describe('Terrain3D', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    map.mapRef.getMap.mockReturnValue(map.instance);

    map.instance.getSource.mockReturnValue({});
    map.instance.isSourceLoaded.mockReturnValue(true);
    map.instance.getStyle.mockReturnValue({});
  });

  afterEach(() => {
    cleanup();
  });

  it('does not render the DEM source when disabled', () => {
    const { queryByTestId } = render(
      <Terrain3D enabled={false} />
    );

    expect(queryByTestId('terrain-source')).toBeNull();

    expect(map.instance.setTerrain).toHaveBeenCalledWith(null);
  });

  it('renders the DEM source and enables terrain when enabled', () => {
    const { getByTestId } = render(
      <Terrain3D enabled />
    );

    const source = getByTestId('terrain-source');

    expect(source.getAttribute('data-id')).toBe(TERRAIN_SOURCE_ID);
    expect(source.getAttribute('data-type')).toBe('raster-dem');

    expect(map.instance.setTerrain).toHaveBeenCalledWith({
      source: TERRAIN_SOURCE_ID,
      exaggeration: MAP_3D_SETTINGS.exaggeration,
    });
  });

  it('waits for the DEM source to load before enabling terrain', () => {
    map.instance.isSourceLoaded.mockReturnValue(false);

    render(<Terrain3D enabled />);

    expect(map.instance.setTerrain).not.toHaveBeenCalledWith({
      source: TERRAIN_SOURCE_ID,
      exaggeration: MAP_3D_SETTINGS.exaggeration,
    });

    const sourceDataHandler = map.instance.on.mock.calls.find(
      ([event]) => event === 'sourcedata'
    )?.[1];

    expect(sourceDataHandler).toBeTypeOf('function');

    map.instance.isSourceLoaded.mockReturnValue(true);

    sourceDataHandler();

    expect(map.instance.setTerrain).toHaveBeenCalledWith({
      source: TERRAIN_SOURCE_ID,
      exaggeration: MAP_3D_SETTINGS.exaggeration,
    });
  });

  it('disables terrain when the component unmounts', () => {
    const { unmount } = render(
      <Terrain3D enabled />
    );

    map.instance.setTerrain.mockClear();

    unmount();

    expect(map.instance.setTerrain).toHaveBeenCalledWith(null);

    expect(map.instance.off).toHaveBeenCalledWith(
      'sourcedata',
      expect.any(Function)
    );
  });

  it('disables terrain when switched from enabled to disabled', () => {
    const { rerender, queryByTestId } = render(
      <Terrain3D enabled />
    );

    map.instance.setTerrain.mockClear();

    rerender(<Terrain3D enabled={false} />);

    expect(queryByTestId('terrain-source')).toBeNull();

    expect(map.instance.setTerrain).toHaveBeenCalledWith(null);
  });
});

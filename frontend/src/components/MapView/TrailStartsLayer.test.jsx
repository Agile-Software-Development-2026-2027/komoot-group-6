import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { Layer, Source } from 'react-map-gl/maplibre';
import TrailStartsLayer from './TrailStartsLayer.jsx';
import { TRAIL_MARKER_STYLE } from '../../config/trailMarkers.config.js';
import { TRAIL_MARKER_IMAGE, drawTrailMarker } from '../../map/trailMarkerImages.js';

// A map that keeps only the names of its images
const map = {
  images: new Set(),
  setMissingStyleImageResolver: vi.fn(),
  hasImage: (name) => map.images.has(name),
  addImage: vi.fn((name) => map.images.add(name)),
  updateImage: vi.fn(),
};

vi.mock('react-map-gl/maplibre', () => ({
  Source: vi.fn(({ children }) => <div>{children}</div>),
  Layer: vi.fn(() => null),
  useMap: () => ({ current: map }),
}));

// jsdom has no canvas: the image is only a description of what would be drawn
vi.mock('../../map/trailMarkerImages.js', async (importOriginal) => ({
  ...(await importOriginal()),
  drawTrailMarker: vi.fn((markerStyle, activity, difficulty) => ({ markerStyle, activity, difficulty })),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  map.images.clear();
});

const collection = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [16.2275, 39.359] },
      properties: { id: 'a', name: 'Test trail', trailType: 'hiking', difficulty: 'E' },
    },
  ],
};

// The function given to the map to draw the images it does not have
const resolver = () => map.setMissingStyleImageResolver.mock.calls.at(-1)[0];

describe('TrailStartsLayer', () => {
  it('renders nothing without data', () => {
    render(<TrailStartsLayer data={null} />);
    expect(Source).not.toHaveBeenCalled();
  });

  it('draws the start points as marker images in a layer called trail-starts', () => {
    render(<TrailStartsLayer data={collection} />);

    expect(Source.mock.calls[0][0]).toMatchObject({ type: 'geojson', data: collection });
    expect(Layer.mock.calls[0][0]).toMatchObject({
      id: 'trail-starts',
      type: 'symbol',
      layout: { 'icon-image': TRAIL_MARKER_IMAGE, 'icon-allow-overlap': true },
    });
  });

  it('draws a marker when the map asks for it, and only trail markers', () => {
    render(<TrailStartsLayer data={collection} />);

    resolver()('trail-marker/alpine/EE');
    resolver()('mountain-peak');

    expect(drawTrailMarker).toHaveBeenCalledTimes(1);
    expect(map.addImage).toHaveBeenCalledWith(
      'trail-marker/alpine/EE',
      { markerStyle: TRAIL_MARKER_STYLE, activity: 'alpine', difficulty: 'EE' },
      { pixelRatio: 2 }
    );
  });

  it('draws again the markers already on the map when the style changes', () => {
    const { rerender } = render(<TrailStartsLayer data={collection} />);
    resolver()('trail-marker/hiking/T');

    const markerStyle = { difficulty: { T: '#111111' }, ungraded: '#999999', activity: { hiking: ['M1 1h2'] } };
    rerender(<TrailStartsLayer data={collection} markerStyle={markerStyle} />);

    expect(map.updateImage).toHaveBeenCalledWith('trail-marker/hiking/T', { markerStyle, activity: 'hiking', difficulty: 'T' });
  });

  it('removes its function from the map when it is removed', () => {
    const { unmount } = render(<TrailStartsLayer data={collection} />);

    unmount();

    expect(map.setMissingStyleImageResolver).toHaveBeenLastCalledWith(null);
  });
});
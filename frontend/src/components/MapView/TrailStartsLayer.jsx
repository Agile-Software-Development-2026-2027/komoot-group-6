import { useEffect, useRef } from 'react';
import { Layer, Source, useMap } from 'react-map-gl/maplibre';
import { MARKER_PIXEL_RATIO, TRAIL_MARKER_STYLE } from '../../config/trailMarkers.config.js';
import { TRAIL_MARKER_IMAGE, drawTrailMarker, readMarkerImageName } from '../../map/trailMarkerImages.js';

const LAYOUT = {
  'icon-image': TRAIL_MARKER_IMAGE,
  // Every start point is always shown, also when it touches another one
  'icon-allow-overlap': true,
  'icon-ignore-placement': true,
};

// Gives the map the marker images: each one is drawn when the map asks for it the first time,
// and the ones already drawn are drawn again when the style changes.
function useTrailMarkerImages(markerStyle) {
  const { current } = useMap();
  const map = current?.getMap?.() ?? current;
  // Names of the images already given to the map
  const drawn = useRef(new Set());

  useEffect(() => {
    if (!map) return undefined;

    const draw = (name) => {
      const marker = readMarkerImageName(name);
      return marker && drawTrailMarker(markerStyle, marker.activity, marker.difficulty);
    };

    // The map calls it for every image it does not have yet (also after a change of the map style)
    map.setMissingStyleImageResolver((name) => {
      const image = draw(name);
      if (!image || map.hasImage(name)) return;
      map.addImage(name, image, { pixelRatio: MARKER_PIXEL_RATIO });
      drawn.current.add(name);
    });
    for (const name of drawn.current) {
      if (map.hasImage(name)) map.updateImage(name, draw(name));
    }
    return () => map.setMissingStyleImageResolver(null);
  }, [map, markerStyle]);
}

/**
 * Draws a round marker on the map for the start point of each trail:
 * the color is the difficulty, the icon inside is the activity (see config/trailMarkers.config.js).
 *
 * @param {object} props
 * @param {object} props.data - GeoJSON FeatureCollection of Points (GET /api/trails).
 * @param {string} [props.id] - Optional custom identifier prefix.
 * @param {object} [props.markerStyle] - Colors and icons; the default ones when missing.
 */
export default function TrailStartsLayer({ data, id = 'trail-starts', markerStyle = TRAIL_MARKER_STYLE }) {
  useTrailMarkerImages(markerStyle);

  if (!data) {
    return null;
  }

  return (
    <Source id={`${id}-source`} type="geojson" data={data}>
      <Layer id={id} type="symbol" layout={LAYOUT} />
    </Source>
  );
}
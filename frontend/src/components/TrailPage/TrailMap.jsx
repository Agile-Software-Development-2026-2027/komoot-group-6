import { setWorkerUrl } from 'maplibre-gl';
import Map, { Layer, NavigationControl, ScaleControl, Source } from 'react-map-gl/maplibre';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  HIDDEN_BASE_LAYERS,
  MAPTILER_API_KEY,
  POINT_ZOOM,
  ROUTE_PADDING,
  resolveMapStyle,
} from '../../config/map.config.js';
import { useTheme } from '../../context/useTheme.js';
import { hideLayers } from '../../map/hideLayers.js';
import { useFirstLabelLayerId } from '../../map/useFirstLabelLayerId.js';
import { routeBounds } from '../../utils/routeBounds.js';
import TrackLayer from '../MapView/TrackLayer.jsx';
import WaypointsLayer from '../Waypoints/WaypointsLayer.jsx';
import styles from './TrailPage.module.css';

// Same setup as MapView: MapLibre draws the map in a separate "worker"
setWorkerUrl(workerUrl);

// Same base map as the home page, with the same layers hidden
const hideBaseLayers = hideLayers(HIDDEN_BASE_LAYERS);

// Contrasting border drawn UNDER the red route: it makes the route stand out on any background,
// like the highlighted tours on Komoot. Drawn below the text labels (place names stay readable).
function RouteCasing({ data, isDark }) {
  const beforeId = useFirstLabelLayerId();

  return (
    <Source id="trail-route-casing-source" type="geojson" data={data}>
      <Layer
        id="trail-route-casing"
        type="line"
        beforeId={beforeId}
        layout={{ 'line-cap': 'round', 'line-join': 'round' }}
        paint={{
          'line-color': isDark ? '#111613' : '#ffffff',
          'line-width': 9,
          'line-opacity': 0.95,
        }}
      />
    </Source>
  );
}

// Map of one trail: the whole route highlighted with a contrasting border, already zoomed
// so that the route fits. "trail" = the GeoJSON Feature returned by GET /api/trails/:id.
// "children" are extra overlays drawn on the map (e.g. the hike replay).
export default function TrailMap({ trail, children }) {
  const { isDark } = useTheme();
  const baseStyle = resolveMapStyle(isDark);
  const bounds = routeBounds(trail.geometry);
  const isRoute = trail.geometry?.type === 'LineString' || trail.geometry?.type === 'MultiLineString';

  if (!MAPTILER_API_KEY || !bounds) {
    return <p className={styles.mapMessage}>Map not available</p>;
  }

  // The route has a real size: fit it. A single point: center on it.
  const [[west, south], [east, north]] = bounds;
  const initialViewState =
    west === east && south === north
      ? { longitude: west, latitude: south, zoom: POINT_ZOOM }
      : { bounds, fitBoundsOptions: { padding: ROUTE_PADDING } };

  return (
    <div className={styles.map}>
      <Map
        initialViewState={initialViewState}
        mapStyle={baseStyle.url}
        transformStyle={hideBaseLayers}
        // Scrolling the page over the map does not zoom it: Ctrl + scroll (two fingers on phones) does
        cooperativeGestures
        style={{ width: '100%', height: '100%' }}
      >
        <NavigationControl position="top-right" showCompass={false} />
        <ScaleControl position="bottom-left" maxWidth={100} unit="metric" />

        {/* Order matters: the border first (below), then the route and waypoints on top */}
        {isRoute && <RouteCasing data={trail} isDark={isDark} />}
        {isRoute && <TrackLayer data={trail} id="trail-route" />}
        <WaypointsLayer waypoints={trail.properties?.waypoints} />
        {children}
      </Map>
    </div>
  );
}
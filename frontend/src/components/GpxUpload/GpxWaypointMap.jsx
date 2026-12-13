import { useMemo } from 'react';
import Map, { Layer, Marker, NavigationControl, Source } from 'react-map-gl/maplibre';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  HIDDEN_BASE_LAYERS,
  MAPTILER_API_KEY,
  POINT_ZOOM,
  resolveMapStyle,
} from '../../config/map.config.js';
import { LAYER_PAINT_COLOR, LAYER_PAINT_WIDTH } from '../../config/theme.js';
import { getWaypointMeta } from '../../config/waypoints.config.js';
import { useTheme } from '../../context/useTheme.js';
import { hideLayers } from '../../map/hideLayers.js';
import { routeBounds } from '../../utils/routeBounds.js';
import { snapPointToRoute } from '../../utils/snapToRoute.js';
import WaypointPin from '../Waypoints/WaypointPin.jsx';
import styles from './GpxWaypointMap.module.css';

const hideBaseLayers = hideLayers(HIDDEN_BASE_LAYERS);

export default function GpxWaypointMap({
  routeFeature,
  waypoints = [],
  draftPoint,
  draftKind = 'waypoint',
  disabled = false,
  onMoveDraft,
  onMoveWaypoint,
}) {
  const { isDark } = useTheme();
  const baseStyle = resolveMapStyle(isDark);
  const bounds = useMemo(() => routeBounds(routeFeature?.geometry), [routeFeature]);
  const draftMeta = getWaypointMeta(draftKind);

  if (!MAPTILER_API_KEY || !bounds) {
    return (
      <div className={styles.fallback}>
        Interactive map preview unavailable.
      </div>
    );
  }

  const [[west, south], [east, north]] = bounds;
  const initialViewState =
    west === east && south === north
      ? { longitude: west, latitude: south, zoom: POINT_ZOOM }
      : { bounds, fitBoundsOptions: { padding: 36 } };

  const snapEvent = (event) => {
    if (disabled || !event?.lngLat) return null;
    const snapped = snapPointToRoute(routeFeature?.geometry, {
      lng: event.lngLat.lng,
      lat: event.lngLat.lat,
    });
    if (snapped && typeof event.target?.setLngLat === 'function') {
      event.target.setLngLat([snapped.lng, snapped.lat]);
    }
    return snapped;
  };

  const handleDraftMove = (event) => {
    const snapped = snapEvent(event);
    if (snapped) onMoveDraft?.(snapped);
  };

  const handleWaypointMove = (id) => (event) => {
    const snapped = snapEvent(event);
    if (snapped) onMoveWaypoint?.(id, snapped);
  };

  return (
    <div className={styles.wrapper} aria-label="Waypoint placement map">
      <Map
        initialViewState={initialViewState}
        mapStyle={baseStyle.url}
        transformStyle={hideBaseLayers}
        onClick={handleDraftMove}
        cursor={disabled ? 'default' : 'crosshair'}
        style={{ width: '100%', height: '100%' }}
      >
        <NavigationControl position="top-right" showCompass={false} />

        <Source id="gpx-upload-route-source" type="geojson" data={routeFeature}>
          <Layer
            id="gpx-upload-route-casing"
            type="line"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{
              'line-color': isDark ? '#111613' : '#ffffff',
              'line-width': LAYER_PAINT_WIDTH + 4,
              'line-opacity': 0.95,
            }}
          />
          <Layer
            id="gpx-upload-route-line"
            type="line"
            layout={{ 'line-cap': 'round', 'line-join': 'round' }}
            paint={{ 'line-color': LAYER_PAINT_COLOR, 'line-width': LAYER_PAINT_WIDTH }}
          />
        </Source>

        {waypoints.map((wp) => (
          <Marker
            key={wp.id}
            longitude={wp.lng}
            latitude={wp.lat}
            anchor="bottom"
            draggable={!disabled}
            onDrag={handleWaypointMove(wp.id)}
            onDragEnd={handleWaypointMove(wp.id)}
            style={{ zIndex: 6 }}
          >
            <WaypointPin
              kind={wp.kind}
              label={`${wp.name} (drag along trail to reposition)`}
              size="sm"
              className={disabled ? '' : styles.draggablePin}
            />
          </Marker>
        ))}

        {draftPoint && !disabled && (
          <Marker
            longitude={draftPoint.lng}
            latitude={draftPoint.lat}
            anchor="center"
            draggable
            onDrag={handleDraftMove}
            onDragEnd={handleDraftMove}
            style={{ zIndex: 10 }}
          >
            <span
              className={styles.draftDot}
              style={{ '--draft-color': draftMeta.color }}
              role="img"
              aria-label="Draggable waypoint position"
              title="Drag along the trail to position the waypoint"
            />
          </Marker>
        )}
      </Map>
    </div>
  );
}

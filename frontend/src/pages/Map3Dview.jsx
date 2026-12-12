
import { useEffect, useRef } from 'react';
import Map, {
  NavigationControl,
  ScaleControl,
} from 'react-map-gl/maplibre';

import Terrain3D from '../components/MapView/Terrain3D.jsx';
import TerrainToggleButton from '../components/MapView/TerrainToggleButton.jsx';
import useMap3D from '../hooks/useMap3D.js';

import {
  MAP_BASE_STYLES,
  DEFAULT_MAP_SETTINGS,
  HIDDEN_BASE_LAYERS,
} from '../config/map.config.js';

import 'maplibre-gl/dist/maplibre-gl.css';

// MapTiler contour layers.
const CONTOUR_LAYER_IDS = [
  'Contour index',
  'Glacier contour index',
  'Contour',
  'Glacier contour',
  'Contour labels',
  'Glacier contour labels',
];

// Hide or restore contour layers depending on the selected mode.
function updateContourVisibility(map, enabled) {
  if (!map || !map.getStyle()) return;

  CONTOUR_LAYER_IDS.forEach((layerId) => {
    if (map.getLayer(layerId)) {
      map.setLayoutProperty(
        layerId,
        'visibility',
        enabled ? 'none' : 'visible'
      );
    }
  });
}

// Preserve the original MapTiler styling while hiding
// unwanted hiking routes and administrative boundaries.
function customizePreviewStyle(layerIds) {
  const hidden = new Set(layerIds);

  return (_previous, next) => ({
    ...next,
    layers: next.layers.map((layer) => {
      if (hidden.has(layer.id)) {
        return {
          ...layer,
          layout: {
            ...layer.layout,
            visibility: 'none',
          },
        };
      }

      return layer;
    }),
  });
}

export default function Map3DPreview() {
  const mapRef = useRef(null);

  const { is3D, maxPitch, toggle3D } = useMap3D();

  const baseStyle = MAP_BASE_STYLES[0];

  const initialViewState = {
    longitude: DEFAULT_MAP_SETTINGS.center[0],
    latitude: DEFAULT_MAP_SETTINGS.center[1],
    zoom: DEFAULT_MAP_SETTINGS.zoom,
    pitch: DEFAULT_MAP_SETTINGS.pitch,
  };

  // Update contour visibility whenever the mode changes.
  useEffect(() => {
    const map = mapRef.current?.getMap();

    updateContourVisibility(map, is3D);
  }, [is3D]);

  // Apply the correct contour visibility after the map loads.
  const handleMapLoad = (event) => {
    updateContourVisibility(event.target, is3D);
  };

  return (
    <div
      style={{
        width: '100%',
        height: '100vh',
        position: 'relative',
      }}
    >
      <Map
        ref={mapRef}
        initialViewState={initialViewState}
        mapStyle={baseStyle.url}
        transformStyle={customizePreviewStyle(HIDDEN_BASE_LAYERS)}
        maxPitch={maxPitch}
        onLoad={handleMapLoad}
        style={{
          width: '100%',
          height: '100%',
        }}
      >
        {/* Enable or disable DEM terrain. */}
        <Terrain3D enabled={is3D} />

        <NavigationControl
          position="top-right"
          showZoom
          showCompass
          visualizePitch
        />

        <ScaleControl position="bottom-right" />
      </Map>

      {/* 2D / 3D toggle button. */}
      <div
        style={{
          position: 'absolute',
          top: 16,
          left: 16,
          zIndex: 10,
        }}
      >
        <TerrainToggleButton
          is3D={is3D}
          onToggle={() => toggle3D(mapRef.current?.getMap())}
        />
      </div>

      {/* Current map mode indicator. */}
      <div
        style={{
          position: 'absolute',
          bottom: 24,
          left: 16,
          zIndex: 10,
          padding: 10,
          background: 'white',
          borderRadius: 8,
        }}
      >
        {is3D ? '3D terrain enabled' : '2D map view'}
      </div>
    </div>
  );
}

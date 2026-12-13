import { useEffect, useRef } from 'react';
import { setWorkerUrl } from 'maplibre-gl';
import Map, {
  NavigationControl,
  ScaleControl,
} from 'react-map-gl/maplibre';

import workerUrl from
  'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

import 'maplibre-gl/dist/maplibre-gl.css';

import {
  DEFAULT_MAP_SETTINGS,
  HIDDEN_BASE_LAYERS,
  MAP_3D_SETTINGS,
  MAPTILER_API_KEY,
  RECENTER_DURATION_MS,
  resolveMapStyle,
} from '../../config/map.config.js';
import { useTheme } from '../../context/useTheme.js';
import useMap3D from '../../hooks/useMap3D.js';
import Terrain3D from './Terrain3D.jsx';
import TerrainToggleButton from './TerrainToggleButton.jsx';
import { hideLayers } from '../../map/hideLayers.js';
import UserLocationControl from './UserLocationControl.jsx';

import styles from './MapView.module.css';

setWorkerUrl(workerUrl);

// Starting view in the right format for react map gl "ricentra"(recenter) comes back here
const [longitude, latitude] = DEFAULT_MAP_SETTINGS.center;
const HOME_VIEW = {
  longitude,
  latitude,
  zoom: DEFAULT_MAP_SETTINGS.zoom,
  pitch: DEFAULT_MAP_SETTINGS.pitch,
  bearing: 0, 
};

//function that ACTUALLY hides the layers in HIDDEN_BASE_LAYERS (see map/hideLayers.js).
const hideBaseLayers = hideLayers(HIDDEN_BASE_LAYERS);

const CONTOUR_LAYER_IDS = [
  'Contour index',
  'Glacier contour index',
  'Contour',
  'Glacier contour',
  'Contour labels',
  'Glacier contour labels',
];

//no contour lines in 3D map
function updateContourVisibility(map, is3D) {
  if (!map || !map.getStyle?.()) return;
  CONTOUR_LAYER_IDS.forEach((layerId) => {
    if (map.getLayer?.(layerId)) {
      map.setLayoutProperty(layerId, 'visibility', is3D ? 'none' : 'visible');
    }
  });
}

// the actual map, baseStyleId chooses the base map. 
// The children (Source, Layer, Popup, panels...) go inside <Map> and there they can use useMap() from react-map-gl. 
// so you can use it to add your own layers, popups, etc. on top of the base map.

export default function MapView({ baseStyleId, children }) {
  const mapRef = useRef(null);
  const { isDark } = useTheme();
  const baseStyle = resolveMapStyle(isDark, baseStyleId);
  const { is3D, maxPitch, toggle3D } = useMap3D();

useEffect(() => {
  updateContourVisibility(mapRef.current?.getMap?.(), is3D);
}, [is3D]);
  
  if (!MAPTILER_API_KEY) {
    return (
      <p>
        Errore nel caricamento della mappa.
      </p>
    );
  }

  // Torna alla vista iniziale.
  const recenterMap = () => {
    const map = mapRef.current;
    if (!map) return;

    // If the location button is following the user, "unlock" it first.
    // MapLibre stops following only after a move without zoom, and this empty
    // jumpTo is one: the dot stays, but the map no longer chases the GPS.
    // Without it, the next GPS update would pull the map back to the user.
    map.jumpTo({});

     map.easeTo({
      center: [HOME_VIEW.longitude, HOME_VIEW.latitude],
      zoom: HOME_VIEW.zoom,
      pitch: is3D ? MAP_3D_SETTINGS.pitch : HOME_VIEW.pitch,
      bearing: HOME_VIEW.bearing,
      duration: RECENTER_DURATION_MS,
    });
  };

  return (
    <div className={styles.mapWrapper}>
      <div className={styles.map} aria-label="Map">
        <Map
          ref={mapRef}
          initialViewState={HOME_VIEW}
          maxPitch={maxPitch}
          mapStyle={baseStyle.url}
          transformStyle={hideBaseLayers}
          onLoad={(event) => updateContourVisibility(event.target, is3D)}
          style={{ width: '100%', height: '100%' }}
        >
          <Terrain3D enabled={is3D} />
          <NavigationControl position="bottom-right" showZoom showCompass visualizePitch />
          <UserLocationControl />
          <ScaleControl position="bottom-left" maxWidth={100} unit="metric" />
          {children}
        </Map>
      </div>

      <button
        type="button"
        className={styles.recenterButton}
        onClick={recenterMap}
        title="Re-center map"
        aria-label="Re-center map"
      >
        <svg
          width="25"
          height="25"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {/* Four corners */}
          <path d="M8 3H5a2 2 0 0 0-2 2v3" />
          <path d="M16 3h3a2 2 0 0 1 2 2v3" />
          <path d="M3 16v3a2 2 0 0 0 2 2h3" />
          <path d="M21 16v3a2 2 0 0 1-2 2h-3" />

          {/* Center plus */}
          <path d="M12 8v8" />
          <path d="M8 12h8" />
        </svg>
      </button>
      
      <div className={styles.terrainToggle}>
        <TerrainToggleButton
          is3D={is3D}
          onToggle={() => toggle3D(mapRef.current?.getMap?.() ?? mapRef.current)}
        />
      </div>
    
    </div>
  );
}
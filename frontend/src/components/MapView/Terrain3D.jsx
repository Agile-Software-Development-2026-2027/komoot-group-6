import { useEffect, useRef } from 'react';
import { Source, useMap } from 'react-map-gl/maplibre';

import {
  TERRAIN_SOURCE_ID,
  TERRAIN_DEM_URL,
  MAP_3D_SETTINGS,
} from '../../config/map.config.js';

/**
 * Adds MapTiler elevation data and enables 3D terrain.
 *
 * Must be rendered inside the react-map-gl Map component.
 */
export default function Terrain3D({
  enabled = false,
  exaggeration = MAP_3D_SETTINGS.exaggeration,
}) {
  const { current: mapRef } = useMap();
  const terrainAppliedRef = useRef(false);

  useEffect(() => {
    const map = mapRef?.getMap();
    if (!map) return undefined;

    const clearTerrain = () => {
      terrainAppliedRef.current = false;
      try {
        // Guard in case the map instance was already destroyed on unmount
        if (map.getStyle()) {
          map.setTerrain(null);
        }
      } catch {
        // Ignore cleanup errors during unmount/teardown
      }
    };

    if (!enabled) {
      clearTerrain();
      return undefined;
    }

    let active = true;

    const applyTerrain = (event) => {
      if (!active) return;

      if (
        event &&
        event.sourceId &&
        event.sourceId !== TERRAIN_SOURCE_ID
      ) {
        return;
      }

      const source = map.getSource(TERRAIN_SOURCE_ID);
      if (!source || !map.isSourceLoaded(TERRAIN_SOURCE_ID)) {
        return;
      }

      try {
        map.setTerrain({
          source: TERRAIN_SOURCE_ID,
          exaggeration,
        });
        terrainAppliedRef.current = true;
      } catch {
        // A terrain failure must not make the map unusable.
        clearTerrain();
      }
    };

    // If terrain is already active and only exaggeration changed, update directly
    if (terrainAppliedRef.current && map.getSource(TERRAIN_SOURCE_ID)) {
      try {
        map.setTerrain({
          source: TERRAIN_SOURCE_ID,
          exaggeration,
        });
        return () => {
          active = false;
        };
      } catch {
        clearTerrain();
      }
    }

    map.on('sourcedata', applyTerrain);
    applyTerrain();

    return () => {
      active = false;
      map.off('sourcedata', applyTerrain);
      clearTerrain();
    };
  }, [mapRef, enabled, exaggeration]);

  if (!enabled) return null;

  return (
    <Source
      id={TERRAIN_SOURCE_ID}
      type="raster-dem"
      url={TERRAIN_DEM_URL}
      tileSize={256}
      encoding="mapbox"
    />
  );
}

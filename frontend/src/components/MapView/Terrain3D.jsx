
import { useEffect } from 'react';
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
  const { current: map } = useMap();

  useEffect(() => {
    if (!map) return undefined;

    if (!enabled) {
      map.setTerrain(null);
      return undefined;
    }

    let active = true;
    let terrainApplied = false;

    // Apply terrain only after the DEM source has loaded.
    const applyTerrain = () => {
      if (!active || terrainApplied) return;

      if (
        map.getSource(TERRAIN_SOURCE_ID) &&
        map.isSourceLoaded(TERRAIN_SOURCE_ID)
      ) {
        try {
          map.setTerrain({
            source: TERRAIN_SOURCE_ID,
            exaggeration,
          });

          terrainApplied = true;
        } catch {
          // A terrain failure must not make the map unusable.
          map.setTerrain(null);
        }
      }
    };

    // The source may finish loading after this effect runs.
    map.on('sourcedata', applyTerrain);
    applyTerrain();

    return () => {
      active = false;
      map.off('sourcedata', applyTerrain);
      map.setTerrain(null);
    };
  }, [map, enabled, exaggeration]);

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


import { useCallback, useState } from 'react';

import { MAP_3D_SETTINGS } from '../config/map.config.js';

export default function useMap3D() {
  const [is3D, setIs3D] = useState(false);

  const maxPitch = is3D ? MAP_3D_SETTINGS.maxPitch : 0;

  const toggle3D = useCallback(
    (map) => {
      const nextIs3D = !is3D;

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (map) {
        map.easeTo({
          pitch: nextIs3D ? MAP_3D_SETTINGS.pitch : 0,
          bearing: 0,
          duration: prefersReducedMotion
            ? 0
            : MAP_3D_SETTINGS.transitionMs,
        });
      }

      setIs3D(nextIs3D);
    },
    [is3D]
  );

  return {
    is3D,
    maxPitch,
    toggle3D,
  };
}

import { useEffect, useMemo, useState } from 'react';
import { getHikeReplay } from '../../services/profileService.js';
import { buildReplayTimeline } from '../../utils/replayTimeline.js';

// Carica il replay dell'escursione di "hiker" sul trail (GET .../replay) e lo trasforma in timeline.
// Restituisce la timeline, oppure null se non c'è (trail non completato, profilo privato, errore).
export function useHikeReplay(authFetch, hiker, feature) {
  const trailId = feature?.properties?.id;
  const [replay, setReplay] = useState(null);

  useEffect(() => {
    if (!authFetch || !hiker || !trailId) return undefined;
    let active = true;
    getHikeReplay(authFetch, hiker, trailId)
      .then((data) => {
        if (active) setReplay({ key: `${hiker}#${trailId}`, data });
      })
      .catch(() => {
        // Nessun replay disponibile: il pulsante resta nascosto
        if (active) setReplay(null);
      });
    return () => {
      active = false;
    };
  }, [authFetch, hiker, trailId]);

  const current = replay?.key === `${hiker}#${trailId}` ? replay.data : null;
  const geometry = feature?.geometry;
  return useMemo(
    () => (current ? buildReplayTimeline(geometry, current.times) : null),
    [current, geometry],
  );
}

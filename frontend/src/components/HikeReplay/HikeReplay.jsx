import { useEffect, useMemo, useState } from 'react';
import { Layer, Marker, Source, useMap } from 'react-map-gl/maplibre';
import { useFirstLabelLayerId } from '../../map/useFirstLabelLayerId.js';
import { formatDistance } from '../../utils/formatTrail.js';
import { buildReplaySegments, formatElapsed, sampleAt, traveledSegments } from '../../utils/replayTimeline.js';
import styles from './HikeReplay.module.css';
import { legendGradient, lineColorExpression, REPLAY_COLOR_MODES } from './replayColors.js';
import { useReplayClock } from './useReplayClock.js';

// Zoom minimo mentre la camera segue il marker
const FOLLOW_ZOOM = 14;

// Legenda della scala di colore attiva: sfumatura con il valore minimo e massimo
function ColorLegend({ mode, stops }) {
  const [low, high] = mode.legend(stops);
  return (
    <div className={styles.legend}>
      <span className={styles.legendBar} style={{ background: legendGradient(stops) }} />
      <span className={styles.legendLabels}>
        <span>{low}</span>
        <span>{high}</span>
      </span>
    </div>
  );
}

// Pendenza istantanea: "↑ 12%", "↓ 8%", "0%" in piano
function formatSlope(slopePct) {
  const rounded = Math.round(slopePct);
  if (rounded === 0) return '0%';
  return `${rounded > 0 ? '↑' : '↓'} ${Math.abs(rounded)}%`;
}

// Replay animato di un'escursione, da mettere dentro <Map>: un marker si muove lungo il percorso
// con il passo della timeline (lento in salita), la camera lo segue, il tratto già percorso si colora
// in base alla velocità o alla pendenza e un riquadro mostra tempo, distanza, velocità e pendenza istantanee.
export default function HikeReplay({ timeline, hiker, onEnd }) {
  const { current: map } = useMap();
  const beforeId = useFirstLabelLayerId();
  const [colorBy, setColorBy] = useState('speed');
  const hikeTime = useReplayClock(timeline.durationSec, onEnd);
  const point = sampleAt(timeline, hikeTime);
  const segments = useMemo(() => buildReplaySegments(timeline), [timeline]);
  const mode = REPLAY_COLOR_MODES[colorBy];
  const stops = useMemo(() => mode.buildStops(segments), [mode, segments]);

  useEffect(() => {
    if (!map) return;
    map.jumpTo({ center: [point.lng, point.lat], zoom: Math.max(map.getZoom(), FOLLOW_ZOOM) });
  }, [map, point.lng, point.lat]);

  return (
    <>
      {/* Sopra il percorso rosso, sotto le etichette della mappa */}
      <Source id="hike-replay-source" type="geojson" data={traveledSegments(segments, hikeTime, point)}>
        <Layer
          id="hike-replay-traveled"
          type="line"
          beforeId={beforeId}
          layout={{ 'line-cap': 'round', 'line-join': 'round' }}
          paint={{ 'line-color': lineColorExpression(mode.property, stops), 'line-width': 6 }}
        />
      </Source>
      <Marker longitude={point.lng} latitude={point.lat} anchor="center">
        <span className={styles.marker} aria-hidden="true" />
      </Marker>
      {/* Not a live region: it changes at every frame. The start and the end are announced by the page */}
      <section className={styles.info} aria-label={`Replay of ${hiker}'s hike`}>
        <span className={styles.hiker}>@{hiker}</span>
        <dl className={styles.stats}>
          <div>
            <dt>Time</dt>
            <dd>{formatElapsed(hikeTime)}</dd>
          </div>
          <div>
            <dt>Distance</dt>
            <dd>{formatDistance(point.distM)} / {formatDistance(timeline.lengthM)}</dd>
          </div>
          <div>
            <dt>Speed</dt>
            <dd>{point.speedKmh.toFixed(1)} km/h</dd>
          </div>
          <div>
            <dt>Slope</dt>
            <dd>{timeline.hasElevation ? formatSlope(point.slopePct) : '—'}</dd>
          </div>
        </dl>
        <div className={styles.modes} role="group" aria-label="Color the route by">
          {Object.entries(REPLAY_COLOR_MODES).map(([key, { label }]) => (
            <button
              key={key}
              type="button"
              className={styles.mode}
              aria-pressed={colorBy === key}
              // Senza quota la pendenza sarebbe sempre 0%: la modalità non è disponibile
              disabled={key === 'slope' && !timeline.hasElevation}
              onClick={() => setColorBy(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <ColorLegend mode={mode} stops={stops} />
        {!timeline.hasElevation && (
          <p className={styles.note}>No elevation data for this trail: slope and pace changes are not available.</p>
        )}
      </section>
    </>
  );
}

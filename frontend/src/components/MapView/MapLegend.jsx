import { useState } from 'react';
import { NARROW_SCREEN_WIDTH } from '../../config/theme.js';
import {
  TRAIL_ACTIVITY_NAMES,
  TRAIL_DIFFICULTY_NAMES,
  TRAIL_MARKER_STYLE,
} from '../../config/trailMarkers.config.js';
import styles from './MapLegend.module.css';

// Open at the start on wide screens; closed on phones, where it would cover the map
function startsOpen() {
  return window.matchMedia?.(`(min-width: ${NARROW_SCREEN_WIDTH + 1}px)`).matches ?? true;
}

// Explains the start points of the map: the color is the difficulty, the icon is the activity.
// It reads the same colors and icons as TrailStartsLayer.
export default function MapLegend({ markerStyle = TRAIL_MARKER_STYLE }) {
  const [open, setOpen] = useState(startsOpen);

  return (
    <section className={styles.legend} aria-label="Map legend">
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls="map-legend-content"
        onClick={() => setOpen((current) => !current)}
      >
        Legend
      </button>
      {open && (
        <div id="map-legend-content" className={styles.content}>
          <p className={styles.title}>Difficulty</p>
          <ul className={styles.list} aria-label="Difficulty">
            {Object.entries(markerStyle.difficulty).map(([grade, color]) => (
              <li key={grade}>
                <span className={styles.marker} style={{ background: color }} aria-hidden="true" />
                {TRAIL_DIFFICULTY_NAMES[grade] ?? grade} <span className={styles.code}>{grade}</span>
              </li>
            ))}
            <li>
              <span className={styles.marker} style={{ background: markerStyle.ungraded }} aria-hidden="true" />
              Not graded
            </li>
          </ul>
          <p className={styles.title}>Activity</p>
          <ul className={styles.list} aria-label="Activity">
            {Object.entries(markerStyle.activity).map(([activity, icon]) => (
              <li key={activity}>
                {/* The icon of the map on a neutral marker */}
                <span className={styles.marker} style={{ background: markerStyle.ungraded }} aria-hidden="true">
                  <svg viewBox="0 0 24 24" className={styles.icon}>
                    {icon.map((path) => <path key={path} d={path} />)}
                  </svg>
                </span>
                {TRAIL_ACTIVITY_NAMES[activity] ?? activity}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
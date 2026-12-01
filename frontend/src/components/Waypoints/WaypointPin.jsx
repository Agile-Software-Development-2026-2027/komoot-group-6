import { getWaypointMeta } from '../../config/waypoints.config.js';
import WaypointIcon from './WaypointIcons.jsx';
import styles from './WaypointPin.module.css';

// Teardrop silhouette pointing downward so MapLibre's anchor="bottom"
// aligns the tip exactly with the waypoint's [lng, lat].
const TEARDROP_PATH =
  'M18 2C9.716 2 3 8.716 3 17c0 10.2 12.6 23.6 14.3 25.4a1 1 0 0 0 1.4 0C20.4 40.6 33 27.2 33 17 33 8.716 26.284 2 18 2Z';

export default function WaypointPin({
  kind = 'waypoint',
  label,
  size = 'md',
  active = false,
  onClick,
  className = '',
}) {
  const meta = getWaypointMeta(kind);
  const iconSize = size === 'sm' ? 13 : 16;
  const classes = [
    styles.pin,
    size === 'sm' ? styles.sm : styles.md,
    active ? styles.active : '',
    onClick ? styles.interactive : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      <svg className={styles.drop} viewBox="0 0 36 46" aria-hidden="true">
        <path
          d={TEARDROP_PATH}
          fill={meta.color}
          stroke="#ffffff"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
      </svg>
      <span className={styles.icon}>
        <WaypointIcon kind={meta.kind} size={iconSize} />
      </span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={classes}
        onClick={onClick}
        aria-label={label ?? meta.label}
        aria-pressed={active}
        title={label ?? meta.label}
        data-kind={meta.kind}
      >
        {content}
      </button>
    );
  }

  return (
    <span
      className={classes}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-kind={meta.kind}
    >
      {content}
    </span>
  );
}

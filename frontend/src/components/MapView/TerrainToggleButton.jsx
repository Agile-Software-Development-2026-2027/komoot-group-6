
import styles from './TerrainToggleButton.module.css';

export default function TerrainToggleButton({ is3D, onToggle }) {
  const label = is3D ? 'Switch to 2D map view' : 'Switch to 3D terrain view';

  return (
    <button
      type="button"
      className={styles.toggleButton}
      aria-pressed={is3D}
      aria-label={label}
      title={label}
      onClick={onToggle}
    >
      <span className={styles.thumb} aria-hidden="true" />
      <span className={styles.option} data-active={!is3D} aria-hidden="true">
        2D
      </span>
      <span className={styles.option} data-active={is3D} aria-hidden="true">
        3D
      </span>
    </button>
  );
}

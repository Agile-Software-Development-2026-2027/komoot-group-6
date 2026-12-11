
import styles from './TerrainToggleButton.module.css';

export default function TerrainToggleButton({ is3D, onToggle }) {
  return (
    <button
      type="button"
      className={styles.toggleButton}
      aria-pressed={is3D}
      aria-label={
        is3D
          ? 'Switch to 2D map view'
          : 'Switch to 3D terrain view'
      }
      onClick={onToggle}
    >
      <span className={styles.icon} aria-hidden="true">
        {is3D ? '2D' : '3D'}
      </span>

      <span>
        {is3D ? '2D View' : '3D View'}
      </span>
    </button>
  );
}

import { useRef, useState } from 'react';
import { updateTrailWaypoints } from '../../services/trailsService.js';
import WaypointEditor from '../GpxUpload/WaypointEditor.jsx';
import styles from './TrailPage.module.css';

export default function TrailWaypointsPanel({ feature, authFetch, onCancel, onSaved }) {
  const editorRef = useRef(null);
  const [waypoints, setWaypoints] = useState(() => feature.properties?.waypoints ?? []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSave() {
    const pending = editorRef.current?.commitPending();
    if (pending && !pending.ok) {
      setError(pending.error);
      return;
    }
    const toSave = pending ? pending.waypoints : waypoints;

    setSaving(true);
    setError('');
    try {
      const result = await updateTrailWaypoints(authFetch, feature.properties.id, toSave);
      onSaved(result?.waypoints ?? toSave);
    } catch (err) {
      setError(err.message || 'Could not save waypoints. Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={styles.waypointsPanel}>
      <WaypointEditor
        ref={editorRef}
        routeFeature={feature}
        waypoints={waypoints}
        disabled={saving}
        onChange={setWaypoints}
      />
      {error && <p className={styles.waypointsError} role="alert">{error}</p>}
      <div className={styles.waypointsActions}>
        <button type="button" className={styles.routeOutlineBtn} disabled={saving} onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className={styles.routePrimaryBtn} disabled={saving} onClick={handleSave}>
          {saving ? 'Saving…' : 'Save waypoints'}
        </button>
      </div>
    </div>
  );
}

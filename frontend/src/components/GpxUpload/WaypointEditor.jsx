import { forwardRef, useImperativeHandle, useMemo, useState } from 'react';
import {
  getWaypointMeta,
  MAX_WAYPOINT_DESCRIPTION_LENGTH,
  MAX_WAYPOINT_NAME_LENGTH,
  MAX_WAYPOINTS_PER_TRAIL,
  WAYPOINT_CATEGORIES,
} from '../../config/waypoints.config.js';
import { pickNextRoutePoint } from '../../utils/snapToRoute.js';
import { CloseIcon, PlusIcon } from '../NearbyPanel/icons.jsx';
import WaypointIcon from '../Waypoints/WaypointIcons.jsx';
import GpxWaypointMap from './GpxWaypointMap.jsx';
import styles from './WaypointEditor.module.css';

function nextWaypointId() {
  return globalThis.crypto?.randomUUID?.() ?? `wp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const WaypointEditor = forwardRef(function WaypointEditor(
  { routeFeature, waypoints = [], disabled = false, onChange },
  ref
) {
  const defaultPoint = useMemo(
    () => pickNextRoutePoint(routeFeature?.geometry, waypoints),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [routeFeature]
  );
  const [draftPoint, setDraftPoint] = useState(defaultPoint);
  const [editingId, setEditingId] = useState(null);
  const [kind, setKind] = useState('viewpoint');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const isEditing = Boolean(editingId && waypoints.some((wp) => wp.id === editingId));
  const canAddMore = waypoints.length < MAX_WAYPOINTS_PER_TRAIL;
  const showForm = isEditing || canAddMore;
  const canSubmit = !disabled && Boolean(name.trim()) && (isEditing || Boolean(draftPoint));

  function resetForm() {
    setEditingId(null);
    setName('');
    setDescription('');
    setKind('viewpoint');
  }

  function applyDraft() {
    const cleanName = name.trim().slice(0, MAX_WAYPOINT_NAME_LENGTH);
    const cleanDesc = description.trim().slice(0, MAX_WAYPOINT_DESCRIPTION_LENGTH);

    if (isEditing) {
      const updated = waypoints.map((wp) => (
        wp.id === editingId
          ? { ...wp, kind, name: cleanName, description: cleanDesc }
          : wp
      ));
      onChange(updated);
      resetForm();
      return updated;
    }

    const next = {
      id: nextWaypointId(),
      kind,
      name: cleanName,
      description: cleanDesc,
      lng: draftPoint.lng,
      lat: draftPoint.lat,
      ...(Number.isFinite(draftPoint.elevationM) ? { elevationM: draftPoint.elevationM } : {}),
    };
    const updated = [...waypoints, next];
    onChange(updated);
    setName('');
    setDescription('');
    setDraftPoint(pickNextRoutePoint(routeFeature?.geometry, updated));
    return updated;
  }

  useImperativeHandle(ref, () => ({
    commitPending() {
      if (!routeFeature) return { ok: true, waypoints };
      const cleanName = name.trim();
      const cleanDesc = description.trim();

      if (isEditing) {
        if (!cleanName) {
          return {
            ok: false,
            error: 'Enter a waypoint name to save your changes, or click Cancel.',
          };
        }
        return { ok: true, waypoints: applyDraft() };
      }

      if (!cleanName && !cleanDesc) {
        return { ok: true, waypoints };
      }

      if (!cleanName) {
        return {
          ok: false,
          error: 'Enter a waypoint name for your draft, or clear the description before saving.',
        };
      }

      if (!canAddMore || !draftPoint) {
        return { ok: false, error: 'Could not add the draft waypoint.' };
      }

      return { ok: true, waypoints: applyDraft() };
    },
  }));

  if (!routeFeature) return null;

  function handleStartEdit(wp) {
    setEditingId(wp.id);
    setKind(wp.kind ?? 'waypoint');
    setName(wp.name ?? '');
    setDescription(wp.description ?? '');
  }

  function handleSubmit() {
    if (!canSubmit) return;
    applyDraft();
  }

  function handleMoveWaypoint(id, snapped) {
    onChange(
      waypoints.map((wp) => (
        wp.id === id
          ? {
            ...wp,
            lng: snapped.lng,
            lat: snapped.lat,
            ...(Number.isFinite(snapped.elevationM) ? { elevationM: snapped.elevationM } : { elevationM: null }),
          }
          : wp
      ))
    );
  }

  function handleRemove(id) {
    if (editingId === id) resetForm();
    onChange(waypoints.filter((wp) => wp.id !== id));
  }

  return (
    <section className={styles.section} aria-label="Trail waypoints">
      <div className={styles.header}>
        <div>
          <h3 className={styles.title}>Waypoints</h3>
          <p className={styles.subtitle}>
            Drag the dot or any pin along the trail to position stops (optional).
          </p>
        </div>
        <span className={styles.counter} aria-live="polite">
          {waypoints.length} / {MAX_WAYPOINTS_PER_TRAIL}
        </span>
      </div>

      <GpxWaypointMap
        routeFeature={routeFeature}
        waypoints={waypoints}
        draftPoint={!isEditing && canAddMore ? draftPoint : null}
        draftKind={kind}
        disabled={disabled}
        onMoveDraft={setDraftPoint}
        onMoveWaypoint={handleMoveWaypoint}
      />

      {showForm ? (
        <div className={styles.form}>
          <div className={styles.categories} role="radiogroup" aria-label="Waypoint icon">
            {WAYPOINT_CATEGORIES.map((category) => {
              const selected = category.kind === kind;
              return (
                <button
                  key={category.kind}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={disabled}
                  className={styles.categoryBtn}
                  data-selected={selected}
                  style={{
                    '--cat-color': category.color,
                    '--cat-tint': category.tint,
                  }}
                  onClick={() => setKind(category.kind)}
                >
                  <WaypointIcon kind={category.kind} size={15} />
                  <span>{category.label}</span>
                </button>
              );
            })}
          </div>

          <div className={styles.inputs}>
            <label className={styles.inputLabel}>
              Waypoint name
              <input
                type="text"
                autoComplete="off"
                maxLength={MAX_WAYPOINT_NAME_LENGTH}
                placeholder="e.g. Rifugio Montenero"
                disabled={disabled}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label className={styles.inputLabel}>
              Description (optional)
              <input
                type="text"
                autoComplete="off"
                maxLength={MAX_WAYPOINT_DESCRIPTION_LENGTH}
                placeholder="e.g. Drinking water, panoramic bench…"
                disabled={disabled}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
          </div>

          <div className={styles.actions}>
            {!isEditing && draftPoint ? (
              <span className={styles.coords}>
                {draftPoint.lat.toFixed(5)}, {draftPoint.lng.toFixed(5)}
              </span>
            ) : (
              <span className={styles.coords}>
                Editing waypoint (drag its pin on the map to move)
              </span>
            )}
            <div className={styles.actionGroup}>
              {isEditing && (
                <button
                  type="button"
                  className={styles.cancelEditBtn}
                  disabled={disabled}
                  onClick={resetForm}
                >
                  Cancel
                </button>
              )}
              <button
                type="button"
                className={styles.addBtn}
                disabled={!canSubmit}
                onClick={handleSubmit}
              >
                {!isEditing && <PlusIcon />}
                {isEditing ? 'Update waypoint' : 'Add waypoint'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <p className={styles.limitNote} role="status">
          Maximum of {MAX_WAYPOINTS_PER_TRAIL} waypoints reached. Remove one or edit an existing stop.
        </p>
      )}

      {waypoints.length > 0 && (
        <ul className={styles.list} aria-label="Added waypoints">
          {waypoints.map((wp) => {
            const meta = getWaypointMeta(wp.kind);
            const active = editingId === wp.id;
            return (
              <li key={wp.id} className={styles.item} data-editing={active}>
                <span
                  className={styles.itemIcon}
                  style={{ backgroundColor: meta.color }}
                  aria-hidden="true"
                >
                  <WaypointIcon kind={meta.kind} size={14} />
                </span>
                <div className={styles.itemBody}>
                  <div className={styles.itemHead}>
                    <strong>{wp.name}</strong>
                    <span
                      className={styles.itemKind}
                      style={{ backgroundColor: meta.tint, color: meta.color }}
                    >
                      {meta.label}
                    </span>
                  </div>
                  {wp.description && <p className={styles.itemDesc}>{wp.description}</p>}
                </div>
                <button
                  type="button"
                  className={styles.editBtn}
                  disabled={disabled}
                  aria-label={`Edit waypoint ${wp.name}`}
                  onClick={() => handleStartEdit(wp)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className={styles.removeBtn}
                  disabled={disabled}
                  aria-label={`Remove waypoint ${wp.name}`}
                  onClick={() => handleRemove(wp.id)}
                >
                  <CloseIcon />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
});

export default WaypointEditor;

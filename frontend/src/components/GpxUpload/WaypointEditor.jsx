import { useMemo, useState } from 'react';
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

export default function WaypointEditor({ routeFeature, waypoints = [], disabled = false, onChange }) {
  const defaultPoint = useMemo(
    () => pickNextRoutePoint(routeFeature?.geometry, []),
    [routeFeature]
  );
  const [draftPoint, setDraftPoint] = useState(defaultPoint);
  const [kind, setKind] = useState('viewpoint');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  if (!routeFeature) return null;

  const canAddMore = waypoints.length < MAX_WAYPOINTS_PER_TRAIL;
  const canConfirm = !disabled && canAddMore && Boolean(draftPoint && name.trim());

  function handleAdd() {
    if (!canConfirm) return;
    const next = {
      id: crypto.randomUUID(),
      kind,
      name: name.trim().slice(0, MAX_WAYPOINT_NAME_LENGTH),
      description: description.trim().slice(0, MAX_WAYPOINT_DESCRIPTION_LENGTH),
      lng: draftPoint.lng,
      lat: draftPoint.lat,
      ...(Number.isFinite(draftPoint.elevationM) ? { elevationM: draftPoint.elevationM } : {}),
    };
    const updated = [...waypoints, next];
    onChange(updated);
    setName('');
    setDescription('');
    setDraftPoint(pickNextRoutePoint(routeFeature?.geometry, updated));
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
        draftPoint={canAddMore ? draftPoint : null}
        draftKind={kind}
        disabled={disabled}
        onMoveDraft={setDraftPoint}
        onMoveWaypoint={handleMoveWaypoint}
      />

      {canAddMore ? (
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
            {draftPoint && (
              <span className={styles.coords}>
                {draftPoint.lat.toFixed(5)}, {draftPoint.lng.toFixed(5)}
              </span>
            )}
            <button
              type="button"
              className={styles.addBtn}
              disabled={!canConfirm}
              onClick={handleAdd}
            >
              <PlusIcon />
              Add waypoint
            </button>
          </div>
        </div>
      ) : (
        <p className={styles.limitNote} role="status">
          Maximum of {MAX_WAYPOINTS_PER_TRAIL} waypoints reached. Remove one to add another.
        </p>
      )}

      {waypoints.length > 0 && (
        <ul className={styles.list} aria-label="Added waypoints">
          {waypoints.map((wp) => {
            const meta = getWaypointMeta(wp.kind);
            return (
              <li key={wp.id} className={styles.item}>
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
}

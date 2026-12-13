import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/useAuth.js';
import {
  completeTrailFromGpx,
  uploadTrail,
  validateGpxFile,
} from '../../services/trailUploadsService.js';
import { formatDuration } from '../../utils/formatTrail.js';
import { prepareTrailCover } from '../../utils/prepareTrailCover.js';
import { routeToSvgPath } from '../../utils/routePath.js';
import { CloseIcon, TrailsIcon } from '../NearbyPanel/icons.jsx';
import TrailUploadFields from './TrailUploadFields.jsx';
import styles from './GpxUploadDialog.module.css';

const MAX_FILES = 5;
const MAX_FILE_MB = 5;
const STATUS = {
  checking: 'Checking GPX…',
  invalid: 'File error',
  saving: 'Saving…',
  failed: 'Save failed',
  saved: 'Saved',
  duplicate: 'Already on map',
  completing: 'Saving hike…',
  completed: 'Completed',
  skipped: 'Kept previous',
};

function formatTimingLine(timing) {
  if (!timing || !Number.isFinite(timing.durationMin)) return null;
  const duration = formatDuration(timing.durationMin);
  const speed = Number.isFinite(timing.avgSpeedKmh) ? ` · ${timing.avgSpeedKmh} km/h` : '';
  return `${duration}${speed}`;
}

function complete({ name, description, difficulty, coverImage, preparingPhoto }) {
  return Boolean(name.trim() && description.trim() && difficulty && coverImage && !preparingPhoto);
}

function fileStatus(entry) {
  if (entry.status === 'ready' && entry.error) return 'failed';
  return entry.status;
}

function queuedFile(file) {
  return {
    id: crypto.randomUUID(),
    file,
    filename: file.name,
    name: file.name.replace(/\.gpx$/i, '').slice(0, 100),
    description: '',
    tagsText: '',
    trailType: 'hiking',
    difficulty: '',
    isPublic: false,
    coverImage: null,
    routeFeature: null,
    waypoints: [],
    timing: null,
    duplicate: null,
    completionResult: null,
    status: 'checking',
  };
}

function gpxRouteFeature(features) {
  const lines = features.flatMap(({ geometry }) =>
    geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates
  ).filter((line) => line.length >= 2);
  if (!lines.length) return null;
  return {
    type: 'Feature',
    properties: {},
    geometry: lines.length === 1
      ? { type: 'LineString', coordinates: lines[0] }
      : { type: 'MultiLineString', coordinates: lines },
  };
}

function gpxPreview(features) {
  const lines = features.flatMap(({ geometry }) =>
    geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates
  );
  return routeToSvgPath({ type: 'MultiLineString', coordinates: lines }, {
    width: 400, height: 110, padding: 14,
  });
}

export default function GpxUploadDialog({ onClose, onSaved, onShowTrail }) {
  const { authFetch } = useAuth();
  const dialogRef = useRef(null);
  const inputRef = useRef(null);
  const browseRef = useRef(null);
  const [entries, setEntries] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const selected = entries.find(({ id }) => id === selectedId) ?? entries[0];
  const ready = entries.filter(({ status }) => status === 'ready');
  const checking = entries.some(({ status }) => status === 'checking');
  const completing = entries.some(({ status }) => status === 'completing');
  const busy = saving || completing;
  const missingDetails = ready.some((entry) => !complete(entry));
  const canSave = !busy && !checking && !missingDetails && ready.length > 0;
  const savedCount = entries.filter(({ status }) => status === 'saved' || status === 'completed').length;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    browseRef.current.focus();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  function update(id, changes) {
    setEntries((current) => current.map((entry) => entry.id === id ? { ...entry, ...changes } : entry));
  }

  async function addFiles(list) {
    if (busy || checking || !list.length) return;
    const available = MAX_FILES - entries.length;
    const added = Array.from(list).slice(0, available).map(queuedFile);
    setNotice(list.length > available ? `You can add up to ${MAX_FILES} files at a time.` : '');
    if (!added.length) return;

    setEntries((current) => [...current, ...added]);
    setSelectedId(added[0].id);
    for (const entry of added) {
      try {
        if (!/\.gpx$/i.test(entry.filename)) throw new Error('Choose a .gpx file.');
        if (entry.file.size > MAX_FILE_MB * 1024 * 1024) throw new Error('This file exceeds 5 MB.');
        const { features, analysis } = await validateGpxFile(authFetch, entry.file);
        const trackName = features[0]?.properties?.name?.trim();
        const timing = analysis?.timing ?? null;
        const duplicate = analysis?.duplicate ?? null;

        if (duplicate?.trailId) {
          update(entry.id, {
            status: 'duplicate',
            name: duplicate.name || trackName?.slice(0, 100) || entry.name,
            timing,
            duplicate,
            existingTrailId: duplicate.trailId,
          });
        } else {
          update(entry.id, {
            status: 'ready',
            name: trackName?.slice(0, 100) || entry.name,
            timing,
            preview: gpxPreview(features),
            routeFeature: gpxRouteFeature(features),
          });
        }
      } catch (error) {
        update(entry.id, { status: 'invalid', error: error.message });
      }
    }
  }

  async function confirmDuplicateCompletion(entry, overwrite) {
    if (busy || !entry.file || !entry.duplicate?.trailId) return;
    update(entry.id, { status: 'completing', error: '' });
    try {
      const result = await completeTrailFromGpx(authFetch, entry.duplicate.trailId, entry.file, { overwrite });
      update(entry.id, {
        status: 'completed',
        completionResult: result,
        file: null,
        error: '',
      });
      onSaved?.();
    } catch (error) {
      if (error.status === 409) {
        update(entry.id, {
          status: 'duplicate',
          duplicate: { ...entry.duplicate, alreadyCompleted: true },
          error: '',
        });
      } else {
        update(entry.id, { status: 'duplicate', error: error.message });
      }
    }
  }

  function removeFile(id) {
    setEntries((current) => current.filter((entry) => entry.id !== id));
    setNotice('');
  }

  async function choosePhoto(id, file) {
    update(id, { preparingPhoto: true, photoError: '', coverImage: null });
    try {
      const coverImage = await prepareTrailCover(file);
      update(id, { coverImage });
    } catch (error) {
      update(id, { photoError: error.message });
    } finally {
      update(id, { preparingPhoto: false });
    }
  }

  async function saveTrails() {
    if (!canSave) return;
    setSaving(true);
    let changed = false;
    try {
      for (const entry of ready) {
        update(entry.id, { status: 'saving', error: '' });
        try {
          const feature = await uploadTrail(authFetch, entry);
          update(entry.id, { status: 'saved', feature, file: null, coverImage: null });
          changed = true;
        } catch (error) {
          const existingTrailId = error.data?.existingTrailId;
          if (existingTrailId) {
            update(entry.id, {
              status: 'duplicate',
              error: '',
              existingTrailId,
              duplicate: {
                trailId: existingTrailId,
                name: error.data?.existingTrailName || entry.name,
                alreadyCompleted: false,
                previousCompletion: null,
              },
            });
          } else {
            update(entry.id, { status: 'ready', error: error.message });
          }
        }
      }
      if (changed) onSaved();
    } finally {
      setSaving(false);
    }
  }

  function closeDialog(event) {
    event.preventDefault();
    if (busy) return;
    dialogRef.current.close();
    onClose();
  }

  const canAdd = !busy && !checking && entries.length < MAX_FILES;
  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="gpx-dialog-title"
      onCancel={closeDialog}
      onKeyDown={(event) => {
        if (event.key === 'Escape') event.stopPropagation();
      }}
    >
      <header className={styles.header}>
        <h2 id="gpx-dialog-title">Add GPX</h2>
        <button type="button" className={styles.iconButton} disabled={saving} onClick={closeDialog} aria-label="Close upload">
          <CloseIcon />
        </button>
      </header>

      <div className={styles.body}>
        <div
          className={styles.drop}
          data-dragging={dragging}
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = canAdd ? 'copy' : 'none';
            if (canAdd) setDragging(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
          }}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            addFiles(event.dataTransfer.files);
          }}
        >
          <span className={styles.dropIcon}><TrailsIcon /></span>
          <div>
            <strong>Drop GPX files here</strong>
            <p>Up to {MAX_FILES} files · {MAX_FILE_MB} MB per file</p>
          </div>
          <button type="button" ref={browseRef} className={styles.outline} disabled={!canAdd}
            onClick={() => inputRef.current.click()}>
            Browse files
          </button>
          <input ref={inputRef} type="file" accept=".gpx" multiple hidden aria-label="GPX files"
            onChange={(event) => {
              const files = Array.from(event.target.files);
              event.target.value = '';
              addFiles(files);
            }} />
        </div>
        {notice && <p className={styles.error} role="alert">{notice}</p>}

        {selected && (
          <div className={styles.workspace}>
            <ul className={styles.queue} aria-label="Files to import">
              {entries.map((entry) => (
                <li key={entry.id} data-active={entry.id === selected.id}>
                  <button type="button" className={styles.chooseFile}
                    aria-pressed={entry.id === selected.id} onClick={() => setSelectedId(entry.id)}>
                    <strong>{entry.filename}</strong>
                    <span data-status={fileStatus(entry)}>
                      {STATUS[fileStatus(entry)] ?? (complete(entry) ? 'Ready' : 'Details needed')}
                    </span>
                  </button>
                  <button type="button" className={styles.iconButton} aria-label={`Remove ${entry.filename}`}
                    disabled={saving || entry.status === 'checking'} onClick={() => removeFile(entry.id)}>
                    <CloseIcon />
                  </button>
                </li>
              ))}
            </ul>

            <section className={styles.editor} aria-label={`Details for ${selected.filename}`}>
              {selected.error && <p className={styles.error} role="alert">{selected.error}</p>}
              {selected.status === 'checking' && <p className={styles.hint} role="status">Validating this GPX file…</p>}

              {(selected.status === 'duplicate' || selected.status === 'completing') && selected.duplicate && (
                <div className={styles.duplicateCard}>
                  <strong className={styles.duplicateTitle}>
                    {selected.duplicate.alreadyCompleted
                      ? `You already completed ${selected.duplicate.name || selected.name}`
                      : `Trail already exists: ${selected.duplicate.name || selected.name}`}
                  </strong>
                  <p className={styles.hint}>
                    {selected.duplicate.alreadyCompleted
                      ? 'Do you want to overwrite your previous results for this hike?'
                      : 'This route matches an existing trail on the map. Would you like to mark it as completed?'}
                  </p>

                  {selected.duplicate.alreadyCompleted && selected.duplicate.previousCompletion && (
                    <div className={styles.timingCompare}>
                      <div className={styles.timingRow}>
                        <span>Previous result</span>
                        <strong>
                          {formatTimingLine(selected.duplicate.previousCompletion) ?? 'No time recorded'}
                          {selected.duplicate.previousCompletion.durationMin != null
                            ? (selected.duplicate.previousCompletion.isEstimated ? ' (estimated)' : ' (GPX)')
                            : ''}
                        </strong>
                      </div>
                      {selected.timing && (
                        <div className={styles.timingRow}>
                          <span>New GPX</span>
                          <strong>
                            {formatTimingLine(selected.timing)}
                            {selected.timing.isEstimated ? ' (estimated)' : ' (from GPX)'}
                          </strong>
                        </div>
                      )}
                    </div>
                  )}

                  {!selected.duplicate.alreadyCompleted && selected.timing && (
                    <div className={styles.timingBanner}>
                      <span className={styles.timingBadge} data-estimated={selected.timing.isEstimated}>
                        {selected.timing.isEstimated ? 'Estimated for your level' : 'Recorded in GPX'}
                      </span>
                      <strong>{formatTimingLine(selected.timing)}</strong>
                    </div>
                  )}

                  <div className={styles.duplicateActions}>
                    <button
                      type="button"
                      className={styles.primary}
                      disabled={busy}
                      onClick={() => confirmDuplicateCompletion(selected, Boolean(selected.duplicate.alreadyCompleted))}
                    >
                      {selected.status === 'completing'
                        ? 'Saving…'
                        : selected.duplicate.alreadyCompleted
                          ? 'Overwrite results'
                          : 'Mark as completed'}
                    </button>
                    {selected.duplicate.alreadyCompleted && (
                      <button
                        type="button"
                        className={styles.outline}
                        disabled={busy}
                        onClick={() => update(selected.id, { status: 'skipped', file: null, error: '' })}
                      >
                        No, keep previous
                      </button>
                    )}
                    <Link to={`/trails/${encodeURIComponent(selected.duplicate.trailId)}`} className={styles.link}>
                      View existing trail
                    </Link>
                  </div>
                </div>
              )}

              {selected.status === 'completed' && (
                <div className={styles.success}>
                  <strong>{selected.duplicate?.name || selected.name}</strong>
                  <p>
                    {selected.completionResult?.overwritten
                      ? 'Your hike results have been updated (points unchanged).'
                      : `Marked as completed (+${selected.completionResult?.pointsEarned ?? 0} pts).`}
                  </p>
                  {selected.completionResult?.levelUp && (
                    <p>
                      Level up! You reached level {selected.completionResult.level}
                      {selected.completionResult.levelName ? ` (${selected.completionResult.levelName})` : ''}.
                    </p>
                  )}
                  {selected.completionResult?.durationMin != null && (
                    <p className={styles.hint}>
                      {formatTimingLine(selected.completionResult)}
                      {selected.completionResult.isEstimated ? ' · estimated for your level' : ' · recorded from GPX'}
                    </p>
                  )}
                  {selected.existingTrailId && (
                    <Link to={`/trails/${encodeURIComponent(selected.existingTrailId)}`} className={styles.link}>
                      View trail
                    </Link>
                  )}
                </div>
              )}

              {selected.status === 'skipped' && (
                <div className={styles.duplicateCard}>
                  <strong className={styles.duplicateTitle}>{selected.duplicate?.name || selected.name}</strong>
                  <p className={styles.hint}>Kept your previous hike results unchanged.</p>
                  {selected.existingTrailId && (
                    <Link to={`/trails/${encodeURIComponent(selected.existingTrailId)}`} className={styles.link}>
                      View existing trail
                    </Link>
                  )}
                </div>
              )}

              {(selected.status === 'ready' || selected.status === 'saving') && (
                <>
                  {selected.timing && (
                    <div className={styles.timingBanner}>
                      <span className={styles.timingBadge} data-estimated={selected.timing.isEstimated}>
                        {selected.timing.isEstimated ? 'Estimated for your level' : 'Time from GPX'}
                      </span>
                      <strong>{formatTimingLine(selected.timing)}</strong>
                    </div>
                  )}
                  <TrailUploadFields
                    key={selected.id}
                    trail={selected}
                    disabled={saving}
                    onChange={(fields) => update(selected.id, { ...fields, error: '' })}
                    onPhoto={(file) => choosePhoto(selected.id, file)}
                  />
                </>
              )}
              {selected.status === 'saved' && (
                <div className={styles.success}>
                  <strong>{selected.name}</strong>
                  <p>{selected.isPublic ? 'Saved as a public trail.' : 'Saved as a private trail.'}</p>
                  <button type="button" className={styles.outline} disabled={saving}
                    onClick={() => {
                      dialogRef.current.close();
                      onShowTrail(selected.feature);
                    }}>
                    Show on map
                  </button>
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {selected && (
        <footer className={styles.footer}>
          <p className={styles.hint} role="status">
            {busy ? 'Saving…' : missingDetails
              ? 'Complete the details for each valid file.'
              : `${savedCount} saved · ${ready.length} ready`}
          </p>
          {ready.length || saving ? (
            <button type="button" className={styles.primary} disabled={!canSave}
              onClick={saveTrails}>
              Save {ready.length === 1 ? 'trail' : 'trails'}
            </button>
          ) : (
            <button type="button" className={styles.outline} disabled={busy} onClick={closeDialog}>Done</button>
          )}
        </footer>
      )}
    </dialog>
  );
}

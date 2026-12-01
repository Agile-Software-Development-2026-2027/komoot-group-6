import { useEffect, useId, useRef, useState } from 'react';
import { POINTS_POPUP_MS, SAVE_MESSAGE_MS } from '../../config/ui.config.js';
import { useTrailCover } from '../../hooks/useTrailCover.js';
import {
  estimateDurationMin,
  formatDistance,
  formatDuration,
  formatElevation,
} from '../../utils/formatTrail.js';
import formStyles from '../GpxUpload/GpxUploadDialog.module.css';
import TrailDetailsLink from '../TrailPage/TrailDetailsLink.jsx';
import LevelUpDialog from '../LevelUpDialog/LevelUpDialog.jsx';
import { DIFFICULTY_LABELS } from './difficulty.js';
import { BookmarkIcon, CheckIcon, ClimbIcon, ClockIcon, DistanceIcon, PinIcon } from './icons.jsx';
import styles from './NearbyPanel.module.css';


const SAVE_LABELS = { save: 'Save', saving: 'Saving...', saved: 'Saved', removing: 'Removing...' };

// Message read by screen readers after a click on the bookmark (it is not shown on screen:
// the visible feedback is the button changing from "Save" to "Saved")
const SAVE_MESSAGES = {
  saved: 'Trail saved',
  'already-saved': 'Trail already saved',
  removed: 'Trail removed from saved',
};

// Error shown under the card, based on the action that failed
const SAVE_ERRORS = {
  save: 'Could not save the trail. Try again.',
  remove: 'Could not remove the trail. Try again.',
};

// Cover drawing colors by difficulty: sky, far mountains, near mountains
const ART_COLORS = {
  easy: ['#e6f2e8', '#b5d9bd', '#6fae7f'],
  moderate: ['#e0eeef', '#a7cdd0', '#4f8f95'],
  hard: ['#e7eaf1', '#b4bdd1', '#5d6b8a'],
};

// Mountain skylines: each trail uses one, chosen from its id
const SKYLINES = [
  ['0,120 60,70 120,105 190,55 260,100 320,75 320,180 0,180', '0,150 70,110 140,140 210,100 280,135 320,120 320,180 0,180'],
  ['0,110 80,60 150,95 220,45 320,95 320,180 0,180', '0,140 90,120 160,95 240,130 320,105 320,180 0,180'],
  ['0,100 50,80 130,40 200,90 270,65 320,85 320,180 0,180', '0,135 60,125 120,100 200,140 260,115 320,130 320,180 0,180'],
];

// Drawn cover, used when the trail has no photo (or the photo does not load)
function TrailArt({ trail }) {
  const [sky, far, near] = ART_COLORS[trail.difficulty] ?? ART_COLORS.moderate;
  const seed = [...String(trail.id)].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const [farPeaks, nearPeaks] = SKYLINES[seed % SKYLINES.length];

  return (
    <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="320" height="180" fill={sky} />
      <circle cx="70" cy="50" r="18" fill="#fff" opacity="0.8" />
      <polygon points={farPeaks} fill={far} />
      <polygon points={nearPeaks} fill={near} />
      {/* Dashed trail climbing between the mountains */}
      <path
        d="M30 180 C90 165 110 150 150 155 S230 135 290 140"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        strokeDasharray="7 6"
        strokeLinecap="round"
        opacity="0.85"
      />
    </svg>
  );
}

// Card of a nearby trail: cover with the bookmark to save it to the profile,
// button to mark/unmark it as completed, name and data (difficulty, estimated time, length, elevation gain).
// The bookmark works as a toggle:
// - trail not saved: the click calls onSave(trailId), which returns a Promise with 'saved' or 'already-saved';
// - trail already saved: the click calls onUnsave(trailId) and removes it from the saved ones.
// isSaved tells whether the trail is already in the user's profile (loaded by the parent): the bookmark starts filled.
// onComplete(trailId, durationMin) marks the trail as completed and returns a Promise.
// onSelect(trail) shows the trail on the map; isSelected highlights the chosen card.
export default function TrailCard({
  trail,
  authFetch,
  onSave,
  onUnsave,
  isSaved: isSavedInProfile = false,
  onComplete,
  onUncomplete,
  onToggleComplete,
  isCompleted = false,
  onSelect,
  isSelected = false,
}) {
  // Bookmark state set by a click on the card (null = the profile decides)
  const [localSaved, setLocalSaved] = useState(null);
  // Bookmark action in progress: 'saving', 'removing' or null
  const [saveAction, setSaveAction] = useState(null);
  // Failed bookmark action: 'save', 'remove' or null
  const [saveError, setSaveError] = useState(null);
  // Key of the confirmation for screen readers: 'saved', 'already-saved', 'removed' or null
  const [saveMessage, setSaveMessage] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [completionError, setCompletionError] = useState('');
  const durationDialog = useRef(null);
  const durationTitle = useId();
  const [localDone, setLocalDone] = useState(null);
  const [failedImage, setFailedImage] = useState(null);
  const imageUrl = useTrailCover(trail, authFetch);
  // points earned popup shown next to complete button
  const [earnedPoints, setEarnedPoints] = useState(null);
  // level up dialog data shown when completing a trail triggers a promotion
  const [levelUpData, setLevelUpData] = useState(null);

  // Until the user clicks, the profile decides:
  // so the bookmark fills in even when the saved list arrives after the card
  const isSaved = localSaved !== null ? localSaved : Boolean(isSavedInProfile || trail.saved);
  const bookmarkState = saveAction ?? (isSaved ? 'saved' : 'save');
  const isDone = localDone !== null ? localDone : Boolean(isCompleted || trail.completed);

  // The confirmation message disappears by itself after a few seconds
  useEffect(() => {
    if (!saveMessage) return undefined;
    const timer = setTimeout(() => setSaveMessage(null), SAVE_MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [saveMessage]);

  // hides points popup after configured milliseconds
  useEffect(() => {
    if (earnedPoints === null) return undefined;
    const timer = setTimeout(() => setEarnedPoints(null), POINTS_POPUP_MS);
    return () => clearTimeout(timer);
  }, [earnedPoints]);

  // Click on the bookmark: saves the trail if it is not saved, otherwise removes it from the saved ones
  async function handleBookmark() {
    if (saveAction) return;
    const removing = isSaved;
    setSaveAction(removing ? 'removing' : 'saving');
    setSaveMessage(null);
    setSaveError(null);
    try {
      if (removing) {
        await onUnsave(trail.id);
        setLocalSaved(false);
        setSaveMessage('removed');
      } else {
        const result = await onSave(trail.id);
        setLocalSaved(true);
        // If onSave does not say how it went, the trail is considered saved now
        setSaveMessage(result === 'already-saved' ? 'already-saved' : 'saved');
      }
    } catch {
      // The bookmark stays as it was and the user can try again
      setSaveError(removing ? 'remove' : 'save');
    } finally {
      setSaveAction(null);
    }
  }

  function handleCompleteClick() {
    if (isDone) {
      void handleToggle(false);
      return;
    }
    setCompletionError('');
    const dialog = durationDialog.current;
    const form = dialog.querySelector('form');
    form.reset();
    dialog.showModal();
    form.elements.minutes.focus();
  }

  function handleDurationSubmit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const durationMin = Number(fields.get('hours')) * 60 + Number(fields.get('minutes'));
    if (!Number.isInteger(durationMin) || durationMin < 1 || durationMin > 2_147_483_647) {
      setCompletionError('Enter a duration of at least one minute.');
      return;
    }
    void handleToggle(true, durationMin);
  }

  async function handleToggle(targetDone, durationMin) {
    if (actionLoading || (!onToggleComplete && !onComplete && !onUncomplete)) return;
    setActionLoading(true);
    setCompletionError('');
    try {
      let result;
      if (onToggleComplete) {
        result = targetDone
          ? await onToggleComplete(trail.id, true, durationMin)
          : await onToggleComplete(trail.id, false);
      } else if (targetDone && onComplete) {
        result = await onComplete(trail.id, durationMin);
      } else if (!targetDone && onUncomplete) {
        result = await onUncomplete(trail.id);
      }
      setLocalDone(targetDone);
      if (targetDone) durationDialog.current?.close();
      // read points earned from response
      const earned = result?.pointsEarned;
      if (targetDone && earned != null) {
        setEarnedPoints(earned);
      }
      // show congratulations modal if the completed trail triggered a level up
      if (targetDone && result?.levelUp) {
        setLevelUpData({ level: result.level, levelName: result.levelName });
      }
    } catch {
      setCompletionError(targetDone
        ? 'Could not complete the trail. Try again.'
        : 'Could not remove the completion. Try again.');
    } finally {
      setActionLoading(false);
    }
  }

  // Bookmark classes: saved (filled), busy (icon pulses while saving or removing),
  // justSaved (small bounce right after the trail is saved)
  const bookmarkClass = [
    styles.bookmark,
    isSaved && styles.isSaved,
    saveAction && styles.isBusy,
    saveMessage === 'saved' && styles.justSaved,
  ].filter(Boolean).join(' ');

  const completeLabel = actionLoading
    ? (isDone ? 'Removing...' : 'Completing...')
    : (isDone ? 'Completed' : 'Mark as completed');

  const completionAlert = completionError && <p role="alert" className={styles.cardError}>{completionError}</p>;

  return (
    <article className={`${styles.card} ${isSelected ? styles.selected : ''}`}>
      <div className={styles.cover}>
        {imageUrl && imageUrl !== failedImage ? (
          <img src={imageUrl} alt="" loading="lazy" onError={() => setFailedImage(imageUrl)} />
        ) : (
          <TrailArt trail={trail} />
        )}
      </div>

      <h3 className={styles.cardTitle}>
        {trail.start && onSelect ? (
          <button
            type="button"
            className={styles.cardLink}
            onClick={() => onSelect(trail)}
            aria-current={isSelected ? 'true' : undefined}
            title="Show on the map"
          >
            {trail.name}
          </button>
        ) : (
          trail.name
        )}
      </h3>

      <dl className={styles.stats}>
        <div title="Difficulty">
          <dt className="visually-hidden">Difficulty</dt>
          <dd>
            <span className={`${styles.dot} ${styles[trail.difficulty] ?? ''}`} aria-hidden="true" />
            {DIFFICULTY_LABELS[trail.difficulty] ?? trail.difficulty}
          </dd>
        </div>
        <div title="Estimated time">
          <dt className="visually-hidden">Estimated time</dt>
          <dd><ClockIcon />{formatDuration(estimateDurationMin(trail.lengthM, trail.elevationGainM))}</dd>
        </div>
        <div title="Length">
          <dt className="visually-hidden">Length</dt>
          <dd><DistanceIcon />{formatDistance(trail.lengthM)}</dd>
        </div>
        <div title="Elevation gain">
          <dt className="visually-hidden">Elevation gain</dt>
          <dd><ClimbIcon />{formatElevation(trail.elevationGainM)}</dd>
        </div>
      </dl>


      <div className={styles.cardFooter}>
        <p className={styles.away}>
          <PinIcon />
          {formatDistance(trail.distanceM)} away
        </p>

        <div className={styles.cardActions}>
          {(onToggleComplete || onComplete) && (
            <div className={styles.completeWrapper}>
              {earnedPoints != null && (
                <span className={styles.pointsPopup} role="status" aria-label={`+${earnedPoints} points`}>
                  +{earnedPoints}
                </span>
              )}
              <button
                type="button"
                className={`${styles.completeBtn} ${isDone ? styles.isCompleted : ''}`}
                onClick={handleCompleteClick}
                disabled={actionLoading && isDone}
                aria-haspopup={!isDone ? 'dialog' : undefined}
                aria-label={`${completeLabel} ${trail.name}`}
                title={isDone ? 'Remove from completed' : 'Mark as completed'}
              >
                <CheckIcon />
              </button>
            </div>
          )}

          <button
            type="button"
            className={bookmarkClass}
            onClick={handleBookmark}
            disabled={saveAction !== null}
            aria-busy={saveAction !== null}
            aria-label={`${SAVE_LABELS[bookmarkState]} ${trail.name}`}
            aria-pressed={isSaved}
            title={isSaved ? 'Remove from your saved trails' : 'Save to your profile'}
          >
            <BookmarkIcon filled={isSaved} />
            {/* Visible text; screen readers already read the aria-label */}
            <span aria-hidden="true">{isSaved ? 'Saved' : 'Save'}</span>
          </button>

          <TrailDetailsLink trailId={trail.id} className={styles.detailsLink}>
            Details
          </TrailDetailsLink>
        </div>
      </div>

      {saveMessage && (
        <p role="status" className="visually-hidden">{SAVE_MESSAGES[saveMessage]}</p>
      )}

      {saveError && (
        <p role="alert" className={styles.cardError}>{SAVE_ERRORS[saveError]}</p>
      )}

      {isDone && completionAlert}

      {(onToggleComplete || onComplete) && (
        <dialog
          ref={durationDialog}
          className={`${formStyles.dialog} ${styles.durationDialog}`}
          aria-labelledby={durationTitle}
          onCancel={(event) => { if (actionLoading) event.preventDefault(); }}
        >
          <form onSubmit={handleDurationSubmit}>
            <header className={formStyles.header}>
              <div>
                <h2 id={durationTitle}>Complete trail</h2>
                <p className={styles.durationTrail}>{trail.name}</p>
              </div>
            </header>
            <div className={formStyles.body}>
              <fieldset className={`${formStyles.pair} ${styles.durationFields}`} disabled={actionLoading}>
                <label className={formStyles.field}>
                  Hours <input name="hours" type="number" min="0" inputMode="numeric" placeholder="0" />
                </label>
                <label className={formStyles.field}>
                  Minutes <input name="minutes" type="number" min="0" inputMode="numeric" placeholder="00" />
                </label>
              </fieldset>
              {completionAlert}
            </div>
            <footer className={formStyles.footer}>
              <button type="button" className={formStyles.outline} disabled={actionLoading} onClick={() => durationDialog.current.close()}>
                Cancel
              </button>
              <button type="submit" className={formStyles.primary} disabled={actionLoading}>
                {actionLoading ? 'Completing...' : 'Complete trail'}
              </button>
            </footer>
          </form>
        </dialog>
      )}

      {levelUpData !== null && (
        <LevelUpDialog
          level={levelUpData.level}
          levelName={levelUpData.levelName}
          onClose={() => setLevelUpData(null)}
        />
      )}
    </article>
  );
}

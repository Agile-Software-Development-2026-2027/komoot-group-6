import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TRAIL_PODIUM_SIZE, TRAIL_TIMES_SIZE } from '../../config/leaderboard.config.js';
import { useAuth } from '../../context/useAuth.js';
import { getTrailTimes } from '../../services/trailsService.js';
import Avatar from '../Avatar.jsx';
import { CrownIcon } from '../NearbyPanel/icons.jsx';
import styles from './TrailTimes.module.css';

// Medal colors, plinth height and place on screen of the 3 fastest (drawn as 2 | 1 | 3)
const PLACES = [styles.first, styles.second, styles.third];

// 9660 -> "2:41:00": always hours, minutes and seconds, so all the times line up
function formatTime(seconds) {
  const total = Math.max(0, Math.round(seconds));
  const minutes = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  return `${Math.floor(total / 3600)}:${minutes}:${String(total % 60).padStart(2, '0')}`;
}

// 9660 -> "PT2H41M0S", the machine-readable value of <time>
function isoDuration(seconds) {
  const total = Math.max(0, Math.round(seconds));
  return `PT${Math.floor(total / 3600)}H${Math.floor((total % 3600) / 60)}M${total % 60}S`;
}

function nameOf(entry) {
  return entry.displayName?.trim() || entry.username;
}

function Time({ seconds }) {
  return <time dateTime={isoDuration(seconds)}>{formatTime(seconds)}</time>;
}

// The name opens the public profile page
function NameLink({ entry }) {
  return (
    <Link to={`/users/${encodeURIComponent(entry.username)}`} className={styles.name}>
      {nameOf(entry)}
    </Link>
  );
}

// The 3 fastest: a column of the podium. "Rank" comes first in the DOM, the CSS draws the plinth at the bottom.
function PodiumPlace({ entry, place }) {
  return (
    <li className={`${styles.place} ${PLACES[place]} ${entry.isMine ? styles.mine : ''}`}>
      <span className={styles.plinth}>
        <span className="visually-hidden">Rank </span>
        {entry.rank}
      </span>
      <span className={styles.person}>
        <span className={styles.avatarRing}>
          {place === 0 && <CrownIcon className={styles.crown} />}
          <Avatar name={nameOf(entry)} size={place === 0 ? 'lg' : 'md'} />
        </span>
        <NameLink entry={entry} />
        {entry.isMine && <span className={styles.you}>You</span>}
        <strong className={styles.podiumTime}>
          <Time seconds={entry.durationSec} />
        </strong>
      </span>
    </li>
  );
}

// Every other time. Estimated times have no rank ("–") and are drawn in gray.
// afterGap: the user's own row, added at the end when it is further down the ranking.
function TimeRow({ entry, afterGap }) {
  const classes = [styles.row, entry.isEstimated && styles.estimated, entry.isMine && styles.mine, afterGap && styles.afterGap];
  return (
    <li className={classes.filter(Boolean).join(' ')}>
      <span className={styles.rank}>
        {entry.rank ? (
          <>
            <span className="visually-hidden">Rank </span>
            {entry.rank}
          </>
        ) : (
          <span aria-hidden="true">–</span>
        )}
      </span>
      <Avatar name={nameOf(entry)} size="sm" />
      <span className={styles.who}>
        <NameLink entry={entry} />
        {entry.isMine && <span className={styles.you}>You</span>}
      </span>
      {entry.fromGpx && <span className={styles.badge}>GPX</span>}
      {entry.isEstimated && <span className={styles.badge}>Estimated</span>}
      <span className={styles.rowTime}>
        <Time seconds={entry.durationSec} />
      </span>
    </li>
  );
}

// "Times" section of the trail page: the 3 fastest hikers on a podium, the others in a list under it.
// Only public profiles are listed; estimated times (no GPX and no typed duration) come last, without a rank.
export default function TrailTimes({ trailId }) {
  const { authFetch } = useAuth();
  // entries: null while loading; failed: the last request did not work
  const [result, setResult] = useState({ entries: null, failed: false });
  // Grows at every "Try again", so the times are requested again
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let ignore = false;
    getTrailTimes(authFetch, trailId)
      .then((entries) => {
        if (!ignore) setResult({ entries, failed: false });
      })
      .catch(() => {
        if (!ignore) setResult({ entries: null, failed: true });
      });
    return () => {
      ignore = true;
    };
  }, [authFetch, trailId, attempt]);

  const { entries, failed } = result;
  const podium = (entries ?? []).filter((entry) => !entry.isEstimated).slice(0, TRAIL_PODIUM_SIZE);
  const rows = (entries ?? []).slice(podium.length);
  // More entries than asked: the last one is the user's own time, further down the ranking
  const hasGap = (entries ?? []).length > TRAIL_TIMES_SIZE;

  return (
    <section className={styles.times} aria-labelledby="trail-times">
      <h2 id="trail-times">Times</h2>
      <p className={styles.subtitle}>The fastest hikers on this trail</p>

      {entries === null && !failed && (
        <p className={styles.note} role="status">Loading times…</p>
      )}

      {failed && (
        <div className={styles.error}>
          <p role="alert">Could not load the times.</p>
          <button
            type="button"
            className={styles.retry}
            onClick={() => {
              setResult({ entries: null, failed: false });
              setAttempt((count) => count + 1);
            }}
          >
            Try again
          </button>
        </div>
      )}

      {entries?.length === 0 && (
        <p className={styles.empty}>No times yet. Complete this trail to set the first one.</p>
      )}

      {podium.length > 0 && (
        <ol className={styles.podium} role="list" aria-label="Podium">
          {podium.map((entry, place) => (
            <PodiumPlace key={entry.username} entry={entry} place={place} />
          ))}
        </ol>
      )}

      {rows.length > 0 && (
        <ol className={styles.list} role="list" aria-label="Other times">
          {rows.map((entry, index) => (
            <TimeRow key={entry.username} entry={entry} afterGap={hasGap && index === rows.length - 1} />
          ))}
        </ol>
      )}

      {entries?.length > 0 && !entries.some((entry) => entry.isMine) && (
        <p className={styles.note}>Only public profiles are listed. Complete this trail to add your time.</p>
      )}
    </section>
  );
}
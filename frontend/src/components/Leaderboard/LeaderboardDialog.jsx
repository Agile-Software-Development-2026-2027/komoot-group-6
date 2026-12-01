import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LEADERBOARD_SIZE } from '../../config/leaderboard.config.js';
import { useAuth } from '../../context/useAuth.js';
import { getLeaderboard } from '../../services/profileService.js';
import Avatar from '../Avatar.jsx';
import {
  AlertIcon,
  ClimbIcon,
  CloseIcon,
  CrownIcon,
  RefreshIcon,
  TrophyIcon,
  UserPlusIcon,
} from '../NearbyPanel/icons.jsx';
import { ChevronRightIcon, PeakIcon } from '../TrailPage/icons.jsx';
import styles from './LeaderboardDialog.module.css';

// Medal colors, plinth height and place on screen of ranks 1, 2 and 3
const PLACES = [styles.first, styles.second, styles.third];
// Avatar colors of the leaderboard, picked by a small hash of the username: the same user
// always gets the same color and two users with the same initials usually do not
const TONES = [styles.tone0, styles.tone1, styles.tone2, styles.tone3, styles.tone4, styles.tone5];

function avatarClass(username) {
  const hash = [...username].reduce((total, char) => (Math.imul(total, 31) + char.charCodeAt(0)) >>> 0, 0);
  return `${styles.avatar} ${TONES[hash % TONES.length]}`;
}

// Length of the points bar of a row, in percent of the most points in the list.
// Not of the first entry: the list is ordered by level first, so #1 can have fewer points.
function pointsShare(totalPoints, maxPoints) {
  const percent = (totalPoints / Math.max(maxPoints, 1)) * 100;
  return Math.min(100, Math.max(0, Math.round(percent * 10) / 10));
}

// How far the user is from the entry above. Null when they already have more points:
// saved levels can be stale and the list is ordered by level first.
function chaseText(entry, previous) {
  const gap = previous.totalPoints - entry.totalPoints;
  if (gap < 0) return null;
  if (gap === 0) return `Tied with #${previous.rank}`;
  return `${gap} ${gap === 1 ? 'pt' : 'pts'} to catch #${previous.rank}`;
}

function trailsText(count) {
  return `${count} ${count === 1 ? 'trail' : 'trails'}`;
}

// "Lvl 5" on screen, "Level 5" for screen readers
function LevelChip({ level }) {
  return (
    <span className={styles.levelChip}>
      <PeakIcon />
      <span aria-hidden="true">Lvl</span>
      <span className="visually-hidden">Level</span> {level}
    </span>
  );
}

// The name opens the public profile page (the CSS stretches the link over the whole item)
function NameLink({ username, name }) {
  return (
    <Link to={`/users/${encodeURIComponent(username)}`} className={styles.profileLink}>
      {name}
    </Link>
  );
}

// The profile page has the switch that makes the profile public
function OpenProfileLink() {
  return (
    <Link to="/profile" className={styles.joinCta}>
      Open my profile <ChevronRightIcon />
    </Link>
  );
}

// Ranks 1-3: a column of the podium, with a big avatar and the rank on the plinth.
function PodiumItem({ entry }) {
  const name = entry.displayName?.trim() || entry.username;
  const classes = `${styles.podium} ${PLACES[entry.rank - 1]}`;

  return (
    <li className={entry.isMine ? `${classes} ${styles.mine}` : classes}>
      {/* First in the DOM, so "Rank 1" is read first: the CSS draws the plinth at the bottom */}
      <span className={styles.plinth}>
        <span className="visually-hidden">Rank </span>
        {entry.rank}
      </span>
      <div className={styles.person}>
        <span className={styles.avatarWrap}>
          {entry.rank === 1 && <CrownIcon className={styles.crown} />}
          <Avatar name={name} size={entry.rank === 1 ? 'lg' : 'md'} className={avatarClass(entry.username)} />
          {entry.isMine && <span className={styles.youBadge}>You</span>}
        </span>
        <NameLink username={entry.username} name={name} />
        <span className={styles.podiumPoints}>
          <strong>{entry.totalPoints}</strong> pts
        </span>
        <span className={styles.podiumMeta}>
          <LevelChip level={entry.level} />
          <span>{trailsText(entry.completedTrails)}</span>
        </span>
      </div>
    </li>
  );
}

// Ranks 4+: a compact row. The row of the user also says how far the entry above is.
function LeaderboardRow({ entry, previous, maxPoints }) {
  const name = entry.displayName?.trim() || entry.username;
  const chase = entry.isMine && previous ? chaseText(entry, previous) : null;

  return (
    <li className={entry.isMine ? `${styles.row} ${styles.mine}` : styles.row}>
      <span className={styles.rank}>
        <span className="visually-hidden">Rank </span>
        {entry.rank}
      </span>
      <Avatar name={name} size="sm" className={avatarClass(entry.username)} />
      <span className={styles.identity}>
        <span className={styles.nameLine}>
          <NameLink username={entry.username} name={name} />
          {entry.isMine && <span className={styles.youBadge}>You</span>}
        </span>
        <span className={styles.meta}>
          <LevelChip level={entry.level} />
          <span className={styles.handle}>@{entry.username}</span>
        </span>
      </span>
      <span className={styles.score}>
        <span>
          <strong>{entry.totalPoints}</strong> pts
        </span>
        <span>{trailsText(entry.completedTrails)}</span>
      </span>
      <span className={styles.bar} aria-hidden="true">
        <span style={{ width: `${pointsShare(entry.totalPoints, maxPoints)}%` }} />
      </span>
      {chase && (
        <span className={styles.chase}>
          <ClimbIcon />
          {chase}
        </span>
      )}
    </li>
  );
}

// One list in rank order, so screen readers and Tab follow the real ranking:
// the CSS only draws the first three as a podium (2 | 1 | 3).
// role="list": Safari/VoiceOver drops the semantics of a list without bullets.
function LeaderboardList({ entries }) {
  const maxPoints = Math.max(...entries.map((entry) => entry.totalPoints));

  return (
    <ol className={styles.list} role="list" aria-label="Leaderboard">
      {entries.map((entry, index) =>
        entry.rank <= 3 ? (
          <PodiumItem key={entry.username} entry={entry} />
        ) : (
          <LeaderboardRow key={entry.username} entry={entry} previous={entries[index - 1]} maxPoints={maxPoints} />
        ),
      )}
    </ol>
  );
}

// Gray shapes of the podium and of the first rows while the leaderboard loads
function LoadingSkeleton() {
  return (
    <div role="status">
      <span className="visually-hidden">Loading the leaderboard…</span>
      <div aria-hidden="true">
        <div className={styles.skeletonPodium}>
          {PLACES.map((place) => (
            <div key={place} className={`${styles.skeletonCol} ${place}`}>
              <span className={`${styles.skeleton} ${styles.skeletonAvatar}`} />
              <span className={`${styles.skeleton} ${styles.skeletonLine}`} />
              <span className={`${styles.skeleton} ${styles.skeletonLine} ${styles.skeletonShort}`} />
              <span className={styles.skeletonPlinth} />
            </div>
          ))}
        </div>
        <div className={styles.skeletonFloor} />
        {[4, 5, 6].map((rank) => (
          <div key={rank} className={styles.skeletonRow}>
            <span className={`${styles.skeleton} ${styles.skeletonRank}`} />
            <span className={`${styles.skeleton} ${styles.skeletonAvatarSm}`} />
            <span className={styles.skeletonText}>
              <span className={`${styles.skeleton} ${styles.skeletonLine}`} />
              <span className={`${styles.skeleton} ${styles.skeletonLine} ${styles.skeletonShort}`} />
            </span>
            <span className={`${styles.skeleton} ${styles.skeletonScore}`} />
          </div>
        ))}
      </div>
    </div>
  );
}

// The request failed: the message and a button to ask again
function ErrorState({ onRetry }) {
  return (
    <div className={styles.state}>
      <span className={styles.errorIcon}>
        <AlertIcon />
      </span>
      <p className={styles.stateTitle} role="alert">Could not load the leaderboard.</p>
      <p className={styles.stateText}>Please try again in a moment.</p>
      <button type="button" className={styles.retry} onClick={onRetry}>
        <RefreshIcon />
        Try again
      </button>
    </div>
  );
}

// No public profile at all: an empty podium and the way to take the first spot
function EmptyState() {
  return (
    <div className={styles.state}>
      <svg
        className={styles.emptyPodium}
        viewBox="0 0 168 96"
        width="168"
        height="96"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <g strokeDasharray="5 4">
          <path d="M10 88V62a6 6 0 0 1 6-6h34a6 6 0 0 1 6 6v26" />
          <path d="M60 88V46a6 6 0 0 1 6-6h36a6 6 0 0 1 6 6v42" />
          <path d="M112 88V70a6 6 0 0 1 6-6h34a6 6 0 0 1 6 6v18" />
        </g>
        {/* Floor and flag share their colors with the real podium (CSS variables of the dialog) */}
        <path d="M4 90h160" style={{ stroke: 'var(--floor)' }} strokeWidth="4" />
        <path d="M84 40V8" style={{ stroke: 'var(--color-muted)' }} />
        <path d="M84 9l17 5.5L84 20z" style={{ fill: 'var(--gold)', stroke: 'var(--gold-ink)' }} />
        <g fill="currentColor" stroke="none" fontWeight="700" textAnchor="middle">
          <text x="33" y="80" fontSize="16">2</text>
          <text x="84" y="72" fontSize="18">1</text>
          <text x="135" y="82" fontSize="14">3</text>
        </g>
      </svg>
      <p className={styles.stateTitle} role="status">No public profiles yet.</p>
      <p className={styles.stateText}>Make your profile public to take the first spot.</p>
      <OpenProfileLink />
    </div>
  );
}

// Private profiles are not ranked: the user may wonder why they are missing
function JoinFooter() {
  return (
    <footer className={styles.join}>
      <span className={styles.joinIcon}>
        <UserPlusIcon />
      </span>
      <div className={styles.joinText}>
        <p className={styles.joinTitle}>Want to see yourself here?</p>
        <p className={styles.joinNote}>
          You are not in this list: only public profiles are ranked (top {LEADERBOARD_SIZE}).
        </p>
      </div>
      <OpenProfileLink />
    </footer>
  );
}

// Window with the global leaderboard: the top public profiles (ordered by level, then total points),
// the first three on a podium and the others in compact rows.
export default function LeaderboardDialog({ onClose }) {
  const { authFetch } = useAuth();
  const dialogRef = useRef(null);
  // entries: null while loading; failed: the last request did not work
  const [result, setResult] = useState({ entries: null, failed: false });
  // Grows at every "Try again", so the leaderboard is requested again
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    // Ignores the answer if the window was closed in the meantime
    let ignore = false;
    getLeaderboard(authFetch)
      .then((entries) => {
        if (!ignore) setResult({ entries, failed: false });
      })
      .catch(() => {
        if (!ignore) setResult({ entries: null, failed: true });
      });
    return () => {
      ignore = true;
    };
  }, [authFetch, attempt]);

  function retry() {
    setResult({ entries: null, failed: false });
    setAttempt((count) => count + 1);
  }

  function closeDialog(event) {
    event.preventDefault();
    dialogRef.current.close();
    onClose();
  }

  const { entries, failed } = result;
  const loading = entries === null && !failed;

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="leaderboard-title"
      onCancel={closeDialog}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing) closeDialog(event);
      }}
    >
      <header className={styles.header}>
        <span className={styles.headerIcon}>
          <TrophyIcon />
        </span>
        <div className={styles.headerText}>
          <h2 id="leaderboard-title">Leaderboard</h2>
          <p className={styles.subtitle}>Top hikers by total points</p>
        </div>
        <button type="button" className={styles.close} onClick={closeDialog} aria-label="Close leaderboard">
          <CloseIcon />
        </button>
      </header>

      <div className={styles.body}>
        {loading && <LoadingSkeleton />}
        {failed && <ErrorState onRetry={retry} />}
        {entries?.length === 0 && <EmptyState />}
        {entries?.length > 0 && <LeaderboardList entries={entries} />}
      </div>

      {/* Outside the scrolling body, so it is always visible */}
      {entries?.length > 0 && !entries.some((entry) => entry.isMine) && <JoinFooter />}
    </dialog>
  );
}
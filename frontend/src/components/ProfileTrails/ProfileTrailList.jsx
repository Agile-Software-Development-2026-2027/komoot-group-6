import { Link } from 'react-router-dom';
import { DIFFICULTY_LABELS } from '../../config/difficulty.config.js';
import { formatDate } from '../../utils/formatDate.js';
import { formatDistance, formatElevation } from '../../utils/formatTrail.js';
import './ProfileTrailList.css';

// Small compass for the empty state: it takes the color of the surrounding text
function CompassIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5l-2 5-5 2 2-5z" />
    </svg>
  );
}

// List of profile trails, read-only. Each row is a link to the trail page,
// with a fixed grid: name and difficulty, then length, ascent and date aligned.
// emptyText is shown, with an invitation to explore trails, when the list is empty.
// hiker (optional): username whose hike the trail page replays (?hiker=...), used on public profiles.
export default function ProfileTrailList({ trails, emptyText, hiker }) {
  const hikerQuery = hiker ? `?hiker=${encodeURIComponent(hiker)}` : '';
  if (trails.length === 0) {
    return (
      <div className="trail-empty">
        <CompassIcon />
        <p>{emptyText}</p>
        <Link to="/" className="trail-empty-action">Explore trails</Link>
      </div>
    );
  }

  return (
    <ul className="trail-list">
      {trails.map((trail) => trail.unavailable ? (
        <li key={trail.id} className="trail-row trail-row-unavailable">
          <span className="trail-row-name">Unavailable trail</span>
          <span className="trail-row-date">{formatDate(trail.date) ?? ''}</span>
        </li>
      ) : (
        <li key={trail.id}>
          <Link to={`/trails/${encodeURIComponent(trail.id)}${hikerQuery}`} className="trail-row">
            <span className="trail-row-title">
              <span className="trail-row-name">{trail.name}</span>
              {trail.difficulty && (
                <span className={`trail-badge trail-badge--${trail.difficulty}`}>
                  {DIFFICULTY_LABELS[trail.difficulty] ?? trail.difficulty}
                </span>
              )}
            </span>
            <span className="trail-row-num">{formatDistance(trail.lengthM)}</span>
            <span className="trail-row-num" aria-label={`Ascent ${formatElevation(trail.ascentM)}`}>
              ↑ {formatElevation(trail.ascentM)}
            </span>
            <span className="trail-row-date">{formatDate(trail.date) ?? ''}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { COMPLETION_BANNER_MS } from '../../config/ui.config.js';
import { getProfilePoints } from '../../services/trailsService.js';
import { ProfileLevel } from '../HikeInfo.jsx';
import { CheckIcon, TrophyIcon } from './icons.jsx';
import styles from './CompletionBanner.module.css';

const COUNT_MS = 650;

export default function CompletionBanner({ completion, authFetch, onDismiss }) {
  const { id, pointsEarned, level, levelName, levelUp } = completion;
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    let active = true;
    let frame;
    const timer = setTimeout(() => onDismiss(id), COMPLETION_BANNER_MS);

    getProfilePoints(authFetch).then(({ totalPoints, level }) => {
      if (!active) return;

      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const previousPoints = reduceMotion ? totalPoints : Math.max(0, totalPoints - pointsEarned);
      const start = performance.now();

      function countPoints(now) {
        const fraction = Math.min(1, Math.max(0, (now - start) / COUNT_MS));
        const points = totalPoints - Math.round((totalPoints - previousPoints) * (1 - fraction) ** 3);
        const pointsToNext = Math.max(0, (level.nextLevelPoints ?? points) - points);
        setProgress({ level: { ...level, pointsToNext }, points });
        if (previousPoints !== totalPoints && fraction < 1) frame = requestAnimationFrame(countPoints);
      }

      countPoints(start);
    }).catch(() => {
      // The completion response already has the points earned and the level.
    });

    return () => {
      active = false;
      clearTimeout(timer);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [authFetch, id, onDismiss, pointsEarned]);

  return createPortal(
    <aside
      aria-label="Trail completion"
      className={[styles.banner, levelUp && styles.levelUp].filter(Boolean).join(' ')}
      style={{ '--banner-duration': COMPLETION_BANNER_MS + 'ms' }}
    >
      <div className={styles.summary}>
        {levelUp ? <TrophyIcon /> : <CheckIcon />}
        <strong>{levelUp ? 'Level up!' : 'Trail completed'}</strong>
        <span className={styles.earned}>+{pointsEarned} pts</span>
      </div>
      {progress ? (
        <ProfileLevel level={progress.level} totalPoints={progress.points} />
      ) : (
        <p className={styles.level}>Level {level}{levelName && ' · ' + levelName}</p>
      )}
    </aside>,
    document.body,
  );
}

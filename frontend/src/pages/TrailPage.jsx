import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import HikeReplay from '../components/HikeReplay/HikeReplay.jsx';
import { useHikeReplay } from '../components/HikeReplay/useHikeReplay.js';
import TrailComments from '../components/TrailPage/TrailComments.jsx';
import TrailDifficulty from '../components/TrailPage/TrailDifficulty.jsx';
import TrailHeader from '../components/TrailPage/TrailHeader.jsx';
import TrailLikeButton from '../components/TrailPage/TrailLikeButton.jsx';
import TrailMap from '../components/TrailPage/TrailMap.jsx';
import TrailShare from '../components/TrailPage/TrailShare.jsx';
import TrailStart from '../components/TrailPage/TrailStart.jsx';
import TrailStats from '../components/TrailPage/TrailStats.jsx';
import TrailTimes from '../components/TrailPage/TrailTimes.jsx';
import TrailWaypointsPanel from '../components/TrailPage/TrailWaypointsPanel.jsx';
import { ChevronLeftIcon } from '../components/TrailPage/icons.jsx';
import { useAuth } from '../context/useAuth.js';
import { useTrailCover } from '../hooks/useTrailCover.js';
import { getTrail } from '../services/trailsService.js';
import { estimateDurationMin } from '../utils/formatTrail.js';
import { isLoop } from '../utils/routeShape.js';
import { trailSummary } from '../utils/trailSummary.js';
import styles from '../components/TrailPage/TrailPage.module.css';

import ElevationProfile from '../components/ElevationChart/ElevationChart.jsx';
import { buildElevationProfile } from '../utils/trailStats.js';
// Page of one trail (the "Hike Page"), at /trails/:id (e.g. /trails/f4ef6996-...).
// It loads the trail from GET /api/trails/:id and shows it like a Komoot tour:
// big photo with the name, key numbers and a one-sentence summary, the map with the
// route, description on the left with difficulty and start on the right, then the comments.
export default function TrailPage() {
  const { id } = useParams();
  // Increases when the user presses "Try again"
  const [attempt, setAttempt] = useState(0);

  // "key": when the id (or the attempt) changes, React creates a new
  // TrailContent from scratch, so it starts again from "loading"
  return (
    <main className={styles.page}>
      <TrailContent key={`${id}-${attempt}`} id={id} onRetry={() => setAttempt((n) => n + 1)} />
    </main>
  );
}

// Loads the trail and shows one of four states: loading, ready, not found, error
function TrailContent({ id, onRetry }) {
  const { isAuthenticated, user, authFetch } = useAuth();
  const [state, setState] = useState({ status: 'loading' });
  const [editingWaypoints, setEditingWaypoints] = useState(false);
  const [replaying, setReplaying] = useState(false);
  // Read by screen readers only when the replay starts and ends (the live panel is not a live region)
  const [replayMessage, setReplayMessage] = useState('');
  // Whose hike to replay: ?hiker=<username> (from a public profile), otherwise the logged-in user
  const [searchParams] = useSearchParams();
  const hiker = searchParams.get('hiker') || user?.username;
  const loadedFeature = state.feature;
  const replayTimeline = useHikeReplay(isAuthenticated ? authFetch : null, hiker, loadedFeature);
  const coverUrl = useTrailCover(loadedFeature?.properties, isAuthenticated ? authFetch : undefined);
  const feature = useMemo(() => {
    if (!loadedFeature || !coverUrl || coverUrl === loadedFeature.properties.imageUrl) return loadedFeature;
    return { ...loadedFeature, properties: { ...loadedFeature.properties, imageUrl: coverUrl } };
  }, [loadedFeature, coverUrl]);

  useEffect(() => {
    // True if the user leaves the page before the answer arrives: the answer is ignored
    let ignore = false;

    getTrail(id, isAuthenticated ? authFetch : undefined, { includeCover: true })
      .then((feature) => {
        if (!ignore) setState({ status: 'ready', feature });
      })
      .catch((error) => {
        if (ignore) return;
        // 404 = no trail with this id, 400 = the id is not even a valid UUID
        const notFound = error.status === 404 || error.status === 400;
        setState({ status: notFound ? 'not-found' : 'error', message: error.message });
      });

    return () => {
      ignore = true;
    };
  }, [id, authFetch, isAuthenticated]);

  if (state.status === 'loading') {
    return (
      <p className={styles.message} role="status">
        Loading trail...
      </p>
    );
  }

  if (state.status === 'not-found') {
    return (
      <section className={styles.message}>
        <h1>Trail not found</h1>
        <p>This trail is currently unavailable.</p>
        <Link to="/" className={styles.messageLink}>Back to the map</Link>
      </section>
    );
  }

  if (state.status === 'error') {
    return (
      <section className={styles.message} role="alert">
        <h1>Could not load the trail</h1>
        <p>{state.message}</p>
        <button type="button" className={styles.retry} onClick={onRetry}>
          Try again
        </button>
      </section>
    );
  }

  // The answer is a GeoJSON Feature: the data is in "properties",
  // the whole route is in "geometry" (the map uses the whole Feature)
  const trail = feature.properties;
  // Not every trail has an estimated duration: we estimate it from length and ascent
  const durationMin = trail.estDurationMin ?? estimateDurationMin(trail.lengthM, trail.ascentM);
  const loop = isLoop(trail.startPoint, feature.geometry);

  //elevation data for the elevation chart
  const elevationData = buildElevationProfile(feature);

  const elevationStats = {
      distanceM: trail.lengthM,
      durationMin,
      ascentM: trail.ascentM,
      descentM: trail.descentM,
    };
  const isRoute = feature.geometry?.type === 'LineString' || feature.geometry?.type === 'MultiLineString';
  const canEditWaypoints = isAuthenticated && Boolean(trail.isOwner) && isRoute;

  return (
    <article className={styles.content}>
      {/* The share action uses the hike recap once this trail is completed. */}
      <div className={styles.topBar}>
        <Link to="/" className={styles.back}>
          <ChevronLeftIcon />
          Back to map
        </Link>
        {isAuthenticated && <TrailShare feature={feature} durationMin={durationMin} />}
      </div>

      {/* On the cover, bottom right: heart with the total likes (SCRUM-15) */}
      <TrailHeader trail={trail}>
        {isAuthenticated && <TrailLikeButton trailId={trail.id} />}
      </TrailHeader>

      {/* The trail at a glance: numbers and one sentence built from them */}
      <div className={styles.overview}>
        <TrailStats trail={trail} durationMin={durationMin} />
        <p className={styles.summary}>{trailSummary(trail, durationMin, loop)}</p>
      </div>

      <section
        className={styles.mapSection}
        aria-labelledby="trail-route"
      >
        <div className={styles.routeHeader}>
          <h2 id="trail-route">Route</h2>
          {replayTimeline && !editingWaypoints && (
            <button
              type="button"
              className={styles.routeOutlineBtn}
              onClick={() => {
                setReplayMessage(replaying ? 'Replay stopped.' : `Replay of @${hiker}'s hike started.`);
                setReplaying(!replaying);
              }}
            >
              {replaying ? 'Stop replay' : 'Replay hike'}
            </button>
          )}
          {canEditWaypoints && (
            <button
              type="button"
              className={styles.routeOutlineBtn}
              onClick={() => setEditingWaypoints((current) => !current)}
            >
              {editingWaypoints ? 'Back to map' : 'Edit waypoints'}
            </button>
          )}
        </div>
        <p className="visually-hidden" aria-live="polite">{replayMessage}</p>
        {editingWaypoints && canEditWaypoints ? (
          <TrailWaypointsPanel
            feature={feature}
            authFetch={authFetch}
            onCancel={() => setEditingWaypoints(false)}
            onSaved={(savedWaypoints) => {
              setState((current) => (
                current.feature
                  ? {
                    ...current,
                    feature: {
                      ...current.feature,
                      properties: { ...current.feature.properties, waypoints: savedWaypoints },
                    },
                  }
                  : current
              ));
              setEditingWaypoints(false);
            }}
          />
        ) : (
          <TrailMap trail={feature}>
            {replaying && replayTimeline && (
              <HikeReplay
                timeline={replayTimeline}
                hiker={hiker}
                onEnd={() => {
                  setReplaying(false);
                  setReplayMessage('Replay finished.');
                }}
              />
            )}
          </TrailMap>
        )}
      </section>

{/* Elevation profile */}
<div className={styles.elevationSection}>
  <h2>Elevation chart</h2>

  <ElevationProfile
    data={elevationData}
    stats={elevationStats}
  />
</div>

      <div className={styles.columns}>
        <section className={styles.section} aria-labelledby="trail-description">
          <h2 id="trail-description">About this trail</h2>
          <p className={styles.sectionText}>{trail.description || 'No description yet.'}</p>
        </section>

        <aside className={styles.side}>
          <TrailDifficulty code={trail.difficulty} />
          <TrailStart startPoint={trail.startPoint} />
        </aside>
      </div>

            {/* Comments on the left, on the right who completed this trail and how long it took (logged-in users only) */}
      <div className={styles.commentsRow}>
        <TrailComments key={user?.id ?? 'guest'} trailId={trail.id} />
        {isAuthenticated && <TrailTimes trailId={trail.id} />}
      </div>
    </article>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getUploadedTrails, updateTrailTags, updateTrailVisibility } from '../../services/trailUploadsService.js';
import { formatDate } from '../../utils/formatDate.js';
import { formatDistance } from '../../utils/formatTrail.js';
import TrailTagsField from '../TrailTagsField.jsx';
import { VisibilityToggle } from './VisibilitySwitch.jsx';
import './UploadedTrails.css';

function hasTag(trail, key) {
  return trail.tags?.some((tag) => tag.toLowerCase() === key);
}

export default function UploadedTrails({ authFetch }) {
  const [trails, setTrails] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [savingId, setSavingId] = useState(null);
  const [updateError, setUpdateError] = useState(null);
  const [selectedTag, setSelectedTag] = useState(null);
  const [editingTags, setEditingTags] = useState(null);

  useEffect(() => {
    let active = true;
    getUploadedTrails(authFetch)
      .then((uploads) => {
        if (active) setTrails(uploads);
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => { active = false; };
  }, [authFetch, attempt]);

  async function changeVisibility(id, isPublic) {
    setSavingId(id);
    setUpdateError(null);
    try {
      const updated = await updateTrailVisibility(authFetch, id, isPublic);
      setTrails((current) => current.map((trail) => trail.id === id ? { ...trail, ...updated } : trail));
    } catch (error) {
      setUpdateError({ id, message: error.message, existingTrailId: error.data?.existingTrailId });
    } finally {
      setSavingId(null);
    }
  }

  function editTags(trail) {
    setUpdateError(null);
    setEditingTags({ id: trail.id, text: trail.tags.join(', ') });
  }

  async function saveTags(event) {
    event.preventDefault();
    if (savingId !== null) return;

    const { id, text } = editingTags;
    setSavingId(id);
    setUpdateError(null);
    try {
      const { tags } = await updateTrailTags(authFetch, id, text);
      const updated = trails.map((trail) => trail.id === id ? { ...trail, tags } : trail);
      setTrails(updated);
      setSelectedTag((key) => key && !updated.some((trail) => hasTag(trail, key)) ? null : key);
      setEditingTags(null);
    } catch (error) {
      setUpdateError({ id, message: error.message });
    } finally {
      setSavingId(null);
    }
  }

  if (loadError) {
    return (
      <div role="alert">
        <p className="profile-status">Could not load your uploads.</p>
        <button type="button" className="profile-outline" onClick={() => {
          setLoadError(false);
          setAttempt((current) => current + 1);
        }}>Try again</button>
      </div>
    );
  }
  if (!trails) return <p className="profile-status" role="status">Loading…</p>;
  if (!trails.length) {
    return (
      <p className="profile-status">
        Open the <Link to="/">map</Link> and use Add GPX to upload your first trail.
      </p>
    );
  }

  const folders = new Map();
  for (const trail of trails) {
    for (const tag of trail.tags ?? []) {
      const key = tag.toLowerCase();
      if (!folders.has(key)) folders.set(key, tag);
    }
  }
  const tagFolders = [...folders].sort(([, first], [, second]) => first.localeCompare(second));
  const visibleTrails = selectedTag === null ? trails : trails.filter((trail) => hasTag(trail, selectedTag));

  return (
    <>
      <p className="uploaded-hint" id="uploaded-trails-visibility">
        Private trails are visible only to you. Other hikers’ bookmarks will show the trail as unavailable until it is public again.
      </p>
      {tagFolders.length > 0 && (
        <div className="uploaded-tag-filters" role="group" aria-label="Filter uploads by tag">
          <button type="button" className="profile-outline" aria-pressed={selectedTag === null}
            onClick={() => setSelectedTag(null)}>All trails</button>
          {tagFolders.map(([key, tag]) => (
            <button type="button" className="profile-outline" key={key} aria-pressed={selectedTag === key}
              onClick={() => setSelectedTag(key)}>{tag}</button>
          ))}
        </div>
      )}
      <ul className="uploaded-trails">
        {visibleTrails.map((trail) => (
          <li className="uploaded-trail" key={trail.id}>
            <div className="uploaded-info">
              <Link to={`/trails/${encodeURIComponent(trail.id)}`}>{trail.name}</Link>
              <p>{formatDistance(trail.length_m)} · {formatDate(trail.created_at)}</p>
              {trail.tags?.length > 0 && <p>{trail.tags.join(', ')}</p>}
            </div>
            <div className="uploaded-visibility">
              <span>{trail.is_public ? 'Public' : 'Private'}</span>
              <VisibilityToggle
                label={`Public visibility for ${trail.name}`}
                hintId="uploaded-trails-visibility"
                isPublic={trail.is_public}
                disabled={savingId !== null}
                onChange={(isPublic) => changeVisibility(trail.id, isPublic)}
              />
            </div>
            {editingTags?.id === trail.id ? (
              <form className="uploaded-tag-form" onSubmit={saveTags}>
                <TrailTagsField
                  value={editingTags.text}
                  disabled={savingId !== null}
                  onChange={(text) => setEditingTags({ id: trail.id, text })}
                />
                <button type="submit" className="profile-outline" disabled={savingId !== null}>Save tags</button>
                <button type="button" className="profile-outline" disabled={savingId !== null}
                  onClick={() => { setEditingTags(null); setUpdateError(null); }}>Cancel</button>
              </form>
            ) : Array.isArray(trail.tags) && (
              <button type="button" className="profile-outline uploaded-tags-edit"
                aria-label={`Edit tags for ${trail.name}`} disabled={savingId !== null}
                onClick={() => editTags(trail)}>Edit tags</button>
            )}
            {updateError?.id === trail.id && (
              <p className="uploaded-error" role="alert">
                {updateError.message}
                {updateError.existingTrailId && (
                  <> <Link to={`/trails/${encodeURIComponent(updateError.existingTrailId)}`}>View existing trail</Link></>
                )}
              </p>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

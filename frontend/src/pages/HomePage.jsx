import { useCallback, useEffect, useRef, useState,useMemo } from 'react';
import { useMap } from 'react-map-gl/maplibre';
import MapLegend from '../components/MapView/MapLegend.jsx';
import MapView from '../components/MapView/MapView.jsx';
import MapToolbar, { ToolbarButton } from '../components/MapView/MapToolbar.jsx';
import TrackLayer from '../components/MapView/TrackLayer.jsx';
import TrackPopup from '../components/MapView/TrackPopup.jsx';
import TrailStartsLayer from '../components/MapView/TrailStartsLayer.jsx';
import WaypointsLayer from '../components/Waypoints/WaypointsLayer.jsx';
import NearbyPanel from '../components/NearbyPanel/NearbyPanel.jsx';
import ProfileSearchDialog from '../components/ProfileSearch/ProfileSearchDialog.jsx';
import LeaderboardDialog from '../components/Leaderboard/LeaderboardDialog.jsx';
import GpxUploadDialog from '../components/GpxUpload/GpxUploadDialog.jsx';
import FriendRequestsButton from '../components/Notifications/FriendRequestsButton.jsx';
import { Link } from 'react-router-dom';
import Avatar from '../components/Avatar.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import { useAuth } from '../context/useAuth.js';
import { PlusIcon, SearchIcon, TrailsIcon, TrophyIcon, FilterIcon } from '../components/NearbyPanel/icons.jsx';
// Files user to filter the trails in the map view according to the selected activities and difficulties.
import {filterMapTrails} from '../utils/filterMapTrails.js';
import TrailFilters from '../components/MapView/TrailFilters.jsx';

import {
  BOUNDS_DEBOUNCE_MS,
  FIT_TRACK_DURATION_MS,
  FIT_TRACK_PADDING,
} from '../config/map.config.js';
import { useLayerEvents } from '../map/useLayerEvents.js';
import { getTrail, getTrailsInBounds } from '../services/trailsService.js';
import { routeBounds } from '../utils/routeBounds.js';
import './HomePage.css';

// Keep map bounds within valid Earth coordinates: when tilted in 3D and zoomed out,
// MapLibre can report values past ±180/±90, which the trails API rejects with 400.
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function clampBbox([west, south, east, north]) {
  const minLng = clamp(west, -180, 180);
  const minLat = clamp(south, -90, 90);
  const maxLng = clamp(east, -180, 180);
  const maxLat = clamp(north, -90, 90);
  if (minLng >= maxLng || minLat >= maxLat) return null;
  return [minLng, minLat, maxLng, maxLat];
}

// Keeps the trails of the visible area up to date: it asks for them at start and after every map move.
// It must be placed inside <MapView> so it can use useMap().
function TrailsInView({ onLoad, revision, authFetch }) {
  const { current: map } = useMap();

  useEffect(() => {
    if (!map) return undefined;

    let timer;
    // Number of the latest request: older responses are discarded
    let lastRequest = 0;

    const load = () => {
      const bbox = clampBbox(map.getBounds().toArray().flat());
      if (!bbox) return;
      const request = ++lastRequest;
      getTrailsInBounds(bbox, authFetch)
        .then((trails) => {
          if (request === lastRequest) onLoad(trails);
        })
        .catch(() => {});
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(load, BOUNDS_DEBOUNCE_MS);
    };

    schedule();
    map.on('moveend', schedule);
    return () => {
      clearTimeout(timer);
      lastRequest += 1;
      map.off('moveend', schedule);
    };
  }, [map, onLoad, revision, authFetch]);

  return null;
}

// Centers the map on the route (a Feature with a LineString) and, when the movement ends, calls onDone.
// If the route has no lines to frame it calls onDone right away.
function FitToTrack({ data, onDone }) {
  const { current: map } = useMap();

  useEffect(() => {
    if (!map || !data) return undefined;

    const bounds = data.geometry?.type === 'Point' ? null : routeBounds(data.geometry);
    if (!bounds) {
      onDone();
      return undefined;
    }

    map.once('moveend', onDone);
    map.fitBounds(
      bounds,
      { padding: FIT_TRACK_PADDING, duration: FIT_TRACK_DURATION_MS },
      { fromNearbyPanel: true }
    );
    return () => map.off('moveend', onDone);
  }, [map, data, onDone]);

  return null;
}

// Calls onSelect when a start point is clicked (layer of TrailStartsLayer).
function TrailClick({ onSelect }) {
  useLayerEvents('trail-starts', { onClick: onSelect });
  return null;
}

// Fullscreen map with trail selection and toolbar panels.
// Components that draw on the map (trails, panels, popups)
// are added as children of <MapView>.
export default function HomePage() {
  const { user, authFetch } = useAuth();
  const name = user?.displayName || user?.username || user?.email || '?';
  // FeatureCollection of the start points of the visible area
  const [trails, setTrails] = useState(null);
  // Filter for the trails in the map view
  // Empty selections mean all activity types and difficulty levels.
const [selectedActivities, setSelectedActivities] = useState([]);
const [selectedDifficulties, setSelectedDifficulties] = useState([]);
const filteredTrails = useMemo(
  () =>
    filterMapTrails(trails, {
      activities: selectedActivities,
      difficulties: selectedDifficulties,
    }),
  [trails, selectedActivities, selectedDifficulties]
);
  const [trailRevision, setTrailRevision] = useState(0);
  // { id, lngLat, properties } of the clicked trail, null if none
  const [selected, setSelected] = useState(null);
  // Feature with the full route of the selected trail
  const [route, setRoute] = useState(null);
  // The popup opens when the map has finished framing the route
  const [popupOpen, setPopupOpen] = useState(false);
  const selectedIdRef = useRef(null);
  // Only one panel can be open at a time (null = none).
  const [openPanel, setOpenPanel] = useState(null);

  const selectTrail = useCallback(
    (properties, start) => {
      const id = properties?.id;
      if (!id) return;
      const lngLat = start ? { lng: start[0], lat: start[1] } : null;
      selectedIdRef.current = id;
      setSelected({ id, lngLat, properties });
      setRoute(null);
      setPopupOpen(false);

      getTrail(id, authFetch, { includeCover: true })
        .then((detail) => {
          if (selectedIdRef.current === id) setRoute(detail);
        })
        // Route cannot be downloaded: the details are shown anyway.
        .catch(() => {
          if (selectedIdRef.current === id) setPopupOpen(true);
        });
    },
    [authFetch]
  );

  const handleSelect = useCallback((feature) => {
    const trail = trails?.features.find((item) => item.properties.id === feature.properties?.id);
    if (trail) selectTrail(trail.properties, trail.geometry.coordinates);
  }, [trails, selectTrail]);

  const handleClose = useCallback(() => {
    selectedIdRef.current = null;
    setSelected(null);
    setRoute(null);
    setPopupOpen(false);
  }, []);

  const handleFitted = useCallback(() => setPopupOpen(true), []);

  // A second click on the same button closes its panel
  const togglePanel = useCallback(
    (name) => setOpenPanel((current) => (current === name ? null : name)),
    []
  );
  const closePanel = useCallback(() => setOpenPanel(null), []);

  return (
    <main className="home">
      <h1 className="visually-hidden">Home</h1>
      {/* Profile icon, top-right: links to the profile page */}
      <Link to="/profile" className="home-profile" aria-label="Profile">
        <Avatar name={name} />
      </Link>
      {/* Bell with the friend requests received, to the left of the profile icon */}
      <div className="home-notifications">
        <FriendRequestsButton
          isOpen={openPanel === 'notifications'}
          onToggle={() => togglePanel('notifications')}
          onClose={closePanel}
        />
      </div>
      {/* Theme toggle button, to the left of the notifications bell */}
      <div className="home-theme">
        <ThemeToggle />
      </div>
      <section className="home-map" aria-label="Map">
        <MapView>
          <TrailsInView onLoad={setTrails} revision={trailRevision} authFetch={authFetch} />

          <TrailStartsLayer data={filteredTrails} />
          <MapLegend />

          {trails && <TrailClick onSelect={handleSelect} />}
          <TrackLayer data={route} />
          <WaypointsLayer
            key={(route?.properties?.id ?? route?.id) ? `waypoints-${route?.properties?.id ?? route?.id}` : 'no-waypoints'}
            waypoints={route?.properties?.waypoints}
          />
          <FitToTrack data={route} onDone={handleFitted} />
          <TrackPopup
            key={selected?.id}
            trail={popupOpen ? (route?.properties ?? selected?.properties) : null}
            lngLat={selected?.lngLat}
            authFetch={authFetch}
            onClose={handleClose}
          />
          <MapToolbar>
            <ToolbarButton
              label="Filter trails"
              icon={<FilterIcon />}
              isActive={openPanel === 'filters'}
              badge={selectedActivities.length + selectedDifficulties.length || undefined}
              onClick={() => togglePanel('filters')}
            />
            <ToolbarButton
              label="Trails nearby"
              icon={<TrailsIcon />}
              isActive={openPanel === 'nearby'}
              onClick={() => togglePanel('nearby')}
            />
            <ToolbarButton
              label="Find public profiles"
              icon={<SearchIcon />}
              isActive={openPanel === 'profiles'}
              popup="dialog"
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                togglePanel('profiles');
              }}
            />
            <ToolbarButton
              label="Leaderboard"
              icon={<TrophyIcon />}
              isActive={openPanel === 'leaderboard'}
              popup="dialog"
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                togglePanel('leaderboard');
              }}
            />
            <ToolbarButton
              label="Add GPX"
              icon={<PlusIcon />}
              isActive={openPanel === 'gpx'}
              popup="dialog"
              onClick={(event) => {
                event.currentTarget.focus({ preventScroll: true });
                togglePanel('gpx');
              }}
            />
          </MapToolbar>
          {/* Filters for the trails in the map view */}
          <TrailFilters
              isOpen={openPanel === 'filters'}
              onClose={closePanel}
              activities={selectedActivities}
              onActivitiesChange={setSelectedActivities}
              difficulties={selectedDifficulties}
              onDifficultiesChange={setSelectedDifficulties}
              visibleCount={filteredTrails?.features.length ?? 0}
              totalCount={trails?.features.length ?? 0}
            />
          {/* Trails near the center of the map, with filters and saving to the profile */}
          <NearbyPanel
            isOpen={openPanel === 'nearby'}
            onClose={closePanel}
            onSelectTrail={(trail) => selectTrail(trail, trail?.start)}
          />
        </MapView>
      </section>
      {openPanel === 'profiles' && <ProfileSearchDialog onClose={closePanel} />}
      {openPanel === 'leaderboard' && <LeaderboardDialog onClose={closePanel} />}
      {openPanel === 'gpx' && (
        <GpxUploadDialog
          onClose={closePanel}
          onSaved={() => setTrailRevision((current) => current + 1)}
          onShowTrail={(trail) => {
            closePanel();
            selectTrail(trail.properties, trail.geometry.coordinates);
          }}
        />
      )}
    </main>
  );
}
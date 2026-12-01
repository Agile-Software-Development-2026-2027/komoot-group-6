import { useEffect, useMemo, useState } from 'react';
import { Marker, Popup } from 'react-map-gl/maplibre';
import { getWaypointMeta, USER_WAYPOINT_KINDS } from '../../config/waypoints.config.js';
import WaypointIcon from './WaypointIcons.jsx';
import WaypointPin from './WaypointPin.jsx';
import styles from './WaypointsLayer.module.css';

function isDisplayableWaypoint(waypoint) {
  return Number.isFinite(waypoint?.lng)
    && Number.isFinite(waypoint?.lat)
    && USER_WAYPOINT_KINDS.has(waypoint?.kind ?? 'waypoint');
}

function waypointKey(waypoint, index) {
  return waypoint.id ?? `${waypoint.kind}-${waypoint.lng}-${waypoint.lat}-${index}`;
}

export default function WaypointsLayer({ waypoints, onSelect }) {
  const validWaypoints = useMemo(
    () => (Array.isArray(waypoints) ? waypoints.filter(isDisplayableWaypoint) : []),
    [waypoints]
  );
  const [activeKey, setActiveKey] = useState(null);

  const activeWaypoint = useMemo(() => {
    if (!activeKey) return null;
    const index = validWaypoints.findIndex((wp, i) => waypointKey(wp, i) === activeKey);
    return index >= 0 ? validWaypoints[index] : null;
  }, [activeKey, validWaypoints]);

  useEffect(() => {
    if (!activeWaypoint) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setActiveKey(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [activeWaypoint]);

  if (validWaypoints.length === 0) return null;

  const activeMeta = activeWaypoint ? getWaypointMeta(activeWaypoint.kind) : null;

  return (
    <>
      {validWaypoints.map((waypoint, index) => {
        const key = waypointKey(waypoint, index);
        const meta = getWaypointMeta(waypoint.kind);
        const isSelected = key === activeKey;
        return (
          <Marker
            key={key}
            longitude={waypoint.lng}
            latitude={waypoint.lat}
            anchor="bottom"
            style={{ zIndex: isSelected ? 5 : 2 }}
          >
            <WaypointPin
              kind={waypoint.kind}
              label={`${waypoint.name} (${meta.label})`}
              active={isSelected}
              onClick={(event) => {
                event.stopPropagation();
                setActiveKey((current) => (current === key ? null : key));
                onSelect?.(waypoint);
              }}
            />
          </Marker>
        );
      })}

      {activeWaypoint && activeMeta && (
        <Popup
          longitude={activeWaypoint.lng}
          latitude={activeWaypoint.lat}
          anchor="left"
          offset={[20, -24]}
          maxWidth="260px"
          closeOnClick={false}
          closeButton
          onClose={() => setActiveKey(null)}
          className={styles.popup}
        >
          <div className={styles.card}>
            <div className={styles.header}>
              <span
                className={styles.badge}
                style={{ backgroundColor: activeMeta.tint, color: activeMeta.color }}
              >
                <WaypointIcon kind={activeMeta.kind} size={14} />
                {activeMeta.label}
              </span>
              {Number.isFinite(activeWaypoint.elevationM) && (
                <span className={styles.elevation}>{Math.round(activeWaypoint.elevationM)} m</span>
              )}
            </div>
            <h3 className={styles.title}>{activeWaypoint.name}</h3>
            {activeWaypoint.description && (
              <p className={styles.description}>{activeWaypoint.description}</p>
            )}
          </div>
        </Popup>
      )}
    </>
  );
}

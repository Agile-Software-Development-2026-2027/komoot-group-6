export const MAX_WAYPOINTS_PER_TRAIL = 5;
export const MAX_WAYPOINT_NAME_LENGTH = 80;
export const MAX_WAYPOINT_DESCRIPTION_LENGTH = 500;

export const WAYPOINT_CATEGORIES = [
  { kind: 'summit', label: 'Summit', color: '#7c3aed', tint: '#f3e8ff' },
  { kind: 'hut', label: 'Hut', color: '#9a5223', tint: '#fef3e6' },
  { kind: 'water', label: 'Water', color: '#0284c7', tint: '#e0f2fe' },
  { kind: 'lake', label: 'Lake', color: '#1d4ed8', tint: '#dbeafe' },
  { kind: 'viewpoint', label: 'Viewpoint', color: '#059669', tint: '#d1fae5' },
  { kind: 'bar', label: 'Bar / Food', color: '#d97706', tint: '#fef3c7' },
  { kind: 'parking', label: 'Parking', color: '#475569', tint: '#e2e8f0' },
  { kind: 'campsite', label: 'Campsite', color: '#15803d', tint: '#dcfce7' },
  { kind: 'waypoint', label: 'Waypoint', color: '#e11d48', tint: '#ffe4e6' },
];

const EXTRA_KINDS = {
  start: { kind: 'start', label: 'Start', color: '#1f6b3a', tint: '#e3f3e8' },
  end: { kind: 'end', label: 'End', color: '#b4232c', tint: '#fdecea' },
};

const BY_KIND = Object.fromEntries([
  ...WAYPOINT_CATEGORIES.map((category) => [category.kind, category]),
  ...Object.entries(EXTRA_KINDS),
]);

export function getWaypointMeta(kind) {
  return BY_KIND[kind] ?? BY_KIND.waypoint;
}

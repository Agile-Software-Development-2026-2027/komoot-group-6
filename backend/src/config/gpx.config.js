// Upload limits in bytes.
export const MAX_GPX_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_COVER_BYTES = 512 * 1024;
export const MAX_TRAIL_FIELD_BYTES = 16 * 1024;

// Waypoint limits and allowed categories (matching database/checkpoints.sql).
export const MAX_WAYPOINTS_PER_TRAIL = 5;
export const MAX_WAYPOINT_NAME_LENGTH = 80;
export const MAX_WAYPOINT_DESCRIPTION_LENGTH = 500;
export const WAYPOINT_KINDS = [
  'summit',
  'hut',
  'water',
  'lake',
  'viewpoint',
  'bar',
  'parking',
  'campsite',
  'waypoint',
];

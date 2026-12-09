// Images of the trail start points: one round marker for each activity and difficulty,
// drawn on a canvas the first time the map needs it.
import { MARKER_SIZE, MARKER_PIXEL_RATIO, ICON_SIZE, ICON_LINE_WIDTH } from '../config/trailMarkers.config.js';
const PREFIX = 'trail-marker';
// Size of a marker in pixels (white border and shadow included) and its sharpness on high density screens


// MapLibre expression: the name of the image of a trail, e.g. trail-marker/alpine/EE
export const TRAIL_MARKER_IMAGE = [
  'concat',
  `${PREFIX}/`,
  ['to-string', ['get', 'trailType']],
  '/',
  ['to-string', ['get', 'difficulty']],
];

// { activity, difficulty } of an image name, null when the image is not a trail marker
export function readMarkerImageName(name) {
  const [prefix, activity, difficulty, ...rest] = String(name).split('/');
  if (prefix !== PREFIX || activity === undefined || difficulty === undefined || rest.length) return null;
  return { activity, difficulty };
}

// The marker in the difficulty color with the white icon of the activity (none for an unknown activity).
// Returns the pixels for map.addImage.
export function drawTrailMarker(markerStyle, activity, difficulty) {
  const size = MARKER_SIZE * MARKER_PIXEL_RATIO;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  context.scale(MARKER_PIXEL_RATIO, MARKER_PIXEL_RATIO);
  const center = MARKER_SIZE / 2;

  // White border with a soft shadow, so the marker stands out on any part of the map
  context.shadowColor = 'rgba(0, 0, 0, 0.35)';
  context.shadowBlur = 3;
  context.shadowOffsetY = 1;
  context.beginPath();
  context.arc(center, center, center - 2, 0, Math.PI * 2);
  context.fillStyle = '#ffffff';
  context.fill();
  context.shadowColor = 'transparent';

  context.beginPath();
  context.arc(center, center, center - 4, 0, Math.PI * 2);
  context.fillStyle = markerStyle.difficulty[difficulty] ?? markerStyle.ungraded;
  context.fill();

  const icon = markerStyle.activity[activity];
  if (icon) {
    context.translate(center - ICON_SIZE / 2, center - ICON_SIZE / 2);
    context.scale(ICON_SIZE / 24, ICON_SIZE / 24);
    context.strokeStyle = '#ffffff';
    context.lineWidth = ICON_LINE_WIDTH;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    for (const path of icon) context.stroke(new Path2D(path));
  }

  return context.getImageData(0, 0, size, size);
}
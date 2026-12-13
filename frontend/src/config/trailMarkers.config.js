import { DIFFICULTIES } from './difficulty.config.js';

// Default look of the trail start points on the map: a round marker with the icon of the activity,
// colored by the difficulty. Map and legend read colors and icons only from here,
// so in the future a style chosen by the user can replace this one.

export const TRAIL_MARKER_STYLE = {
  // CAI difficulty -> color of the marker (the white icon is at least 3:1 on each one)
  difficulty: {
    T: '#0ca678',
    E: '#e37400',
    EE: '#a61e1e',
    EEA: '#3b1f6b',
  },
  // Trails without a difficulty even tho every trail should have one
  ungraded: '#868e96',
  // Activity -> icon drawn in white inside the marker: SVG paths on a 24x24 grid, drawn as lines
  activity: {
    // A walker with a stick
    hiking: [
      'M14 3.4a1.3 1.3 0 1 1 0 2.6a1.3 1.3 0 1 1 0-2.6z',
      'M13 8.5l-1.6 5.5',
      'M11.4 14l-2.4 3.2-1.2 3.8',
      'M11.4 14l2.6 3 .4 4',
      'M12.7 9.6l3 1.8',
      'M16.6 9.2l1.6 11.8',
    ],
    // A peak with snow on the top
    alpine: [
      'M2.5 20.5L9.5 6.5l4.6 8.3 2.4-3.8 5 9.5z',
      'M7.1 11.3l2.4 1.7 2.6-1.6',
    ],
    // A carabiner, tilted
    via_ferrata: [
      'M8.4 9.2l1.7-3a4.5 4.5 0 0 1 6.2-1.7l.4.3a4.5 4.5 0 0 1 1.7 6.1l-4 6.9a4.5 4.5 0 0 1-6.2 1.7l-.4-.3a4.5 4.5 0 0 1-1.7-6.1',
      'M6.1 13.1l3.9-1.8',
    ],
    // A runner
    trail_running: [
      'M15.8 2.9a1.3 1.3 0 1 1 0 2.6a1.3 1.3 0 1 1 0-2.6z',
      'M14.3 8.2l-2.5 5.6',
      'M11.8 13.8l3.6 2.4-1.2 4.6',
      'M11.8 13.8l-2.3 3.4H5.5',
      'M14 9.3l3 1.4 1.6-2.2',
      'M14 9.3l-3.2.4-1.6 3',
    ],
  },
};

// Names shown in the legend: { T: 'Easy', E: 'Intermediate', EE: 'Difficult', EEA: 'Expert' }
export const TRAIL_DIFFICULTY_NAMES = Object.fromEntries(DIFFICULTIES.map(({ cai, label }) => [cai, label]));

// Marker colors by level ({ easy: '#0ca678', ... }): the dots of the trail cards match the map
export const TRAIL_DIFFICULTY_COLORS = Object.fromEntries(
  DIFFICULTIES.map(({ value, cai }) => [value, TRAIL_MARKER_STYLE.difficulty[cai]]),
);

export const TRAIL_ACTIVITY_NAMES = {
  hiking: 'Hiking',
  alpine: 'Alpine',
  via_ferrata: 'Via ferrata',
  trail_running: 'Trail running',
};

// Size of a marker in pixels (white border and shadow included) and its sharpness on high density screens
export const MARKER_SIZE = 32;
export const MARKER_PIXEL_RATIO = 2;

// Images of the trail start points: one round marker for each activity and difficulty,
// drawn on a canvas the first time the map needs it.
export const ICON_SIZE = 18;
export const ICON_LINE_WIDTH = 2.2;
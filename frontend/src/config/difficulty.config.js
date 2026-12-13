// Difficulty levels of the trails. The database stores the CAI scale (T, E, EE, EEA):
// the app shows one level for each CAI grade, with the same name everywhere
// (map legend, filters, trail cards, trail page, profile).
// value = level used by the code and by the CSS classes, cai = grade in the database, label = text shown.
export const DIFFICULTIES = [
  { value: 'easy', cai: 'T', label: 'Easy' },
  { value: 'moderate', cai: 'E', label: 'Intermediate' },
  { value: 'hard', cai: 'EE', label: 'Difficult' },
  { value: 'expert', cai: 'EEA', label: 'Expert' },
];

// { T: 'easy', E: 'moderate', EE: 'hard', EEA: 'expert' }
export const CAI_TO_DIFFICULTY = Object.fromEntries(DIFFICULTIES.map(({ cai, value }) => [cai, value]));

// { easy: 'Easy', moderate: 'Intermediate', hard: 'Difficult', expert: 'Expert' }
export const DIFFICULTY_LABELS = Object.fromEntries(DIFFICULTIES.map(({ value, label }) => [value, label]));
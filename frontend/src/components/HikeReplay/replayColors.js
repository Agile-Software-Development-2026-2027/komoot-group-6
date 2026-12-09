// Scale di colore del tratto percorso nel replay. La velocità si adatta all'escursione:
// con valori fissi il passo stimato (quasi sempre tra 1 e 4 km/h) avrebbe sempre lo stesso colore.
// "property" è la proprietà dei tratti (vedi buildReplaySegments in utils/replayTimeline.js).

// Percentili usati come estremi: ignorano i picchi dovuti al rumore della quota
const LOW_PERCENTILE = 0.05;
const HIGH_PERCENTILE = 0.95;
// Ampiezza minima delle scale, per i percorsi quasi uniformi
const MIN_SPEED_SPAN_KMH = 0.5;

// Valore al percentile p (0..1) di una lista già ordinata
function percentile(sorted, p) {
  return sorted[Math.round(p * (sorted.length - 1))];
}

function sortedValues(segments, property) {
  return segments.map((segment) => segment[property]).filter(Number.isFinite).sort((a, b) => a - b);
}

// Velocità: dal tratto più lento (rosso) al più veloce (verde) di questa escursione
function speedStops(segments) {
  const values = sortedValues(segments, 'speedKmh');
  const low = values.length ? percentile(values, LOW_PERCENTILE) : 0;
  const high = Math.max(values.length ? percentile(values, HIGH_PERCENTILE) : 0, low + MIN_SPEED_SPAN_KMH);
  const colors = ['#d73027', '#fc8d59', '#91cf60', '#1a9850'];
  return colors.map((color, i) => [low + ((high - low) * i) / (colors.length - 1), color]);
}

// Pendenza: scala fissa sulla ripidità (salita o discesa), perché è un dato fisico confrontabile
// tra percorsi: piano (verde) → ripido (rosso) → molto ripido (viola).
const STEEPNESS_STOPS = [
  [0, '#1a9850'], [5, '#a6d96a'], [10, '#fdd835'], [15, '#fb8c00'], [20, '#e53935'], [30, '#8e24aa'],
];

export const REPLAY_COLOR_MODES = {
  speed: {
    label: 'Speed',
    property: 'speedKmh',
    buildStops: speedStops,
    legend: (stops) => [`${stops[0][0].toFixed(1)} km/h`, `${stops[stops.length - 1][0].toFixed(1)} km/h`],
  },
  slope: {
    label: 'Slope',
    property: 'steepnessPct',
    buildStops: () => STEEPNESS_STOPS,
    legend: (stops) => ['0%', `${stops[stops.length - 1][0]}%+`],
  },
};

// Espressione MapLibre per "line-color": interpola il colore sul valore del tratto.
export function lineColorExpression(property, stops) {
  return ['interpolate', ['linear'], ['get', property], ...stops.flat()];
}

// Sfumatura CSS per la legenda, con gli stessi colori della linea.
export function legendGradient(stops) {
  const min = stops[0][0];
  const span = stops[stops.length - 1][0] - min;
  const parts = stops.map(([value, color]) => `${color} ${((value - min) / span) * 100}%`);
  return `linear-gradient(to right, ${parts.join(', ')})`;
}

import { afterEach, describe, expect, it, vi } from 'vitest';
import { MARKER_PIXEL_RATIO, MARKER_SIZE, TRAIL_MARKER_STYLE } from '../config/trailMarkers.config.js';
import { TRAIL_MARKER_IMAGE, drawTrailMarker, readMarkerImageName } from './trailMarkerImages.js';

// Evaluates the MapLibre expression of the image name on the properties of one trail
function evaluate(expression, properties) {
  if (!Array.isArray(expression)) return expression;
  const [operator, ...args] = expression;
  if (operator === 'get') return properties[args[0]];
  if (operator === 'to-string') return String(evaluate(args[0], properties) ?? '');
  if (operator === 'concat') return args.map((arg) => evaluate(arg, properties)).join('');
  throw new Error(`Unexpected expression ${operator}`);
}

// jsdom has no canvas: a context that only records what is drawn
function fakeCanvas() {
  const drawing = { fills: [], strokes: [] };
  const context = {
    scale: vi.fn(),
    translate: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill() {
      drawing.fills.push(this.fillStyle);
    },
    stroke(path) {
      drawing.strokes.push(path.d);
    },
    getImageData: (x, y, width, height) => ({ width, height }),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
  vi.stubGlobal('Path2D', class {
    constructor(d) {
      this.d = d;
    }
  });
  return drawing;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('trail marker image name', () => {
  it('is made of the activity and the difficulty of the trail', () => {
    expect(evaluate(TRAIL_MARKER_IMAGE, { trailType: 'alpine', difficulty: 'EE' })).toBe('trail-marker/alpine/EE');
    expect(evaluate(TRAIL_MARKER_IMAGE, { trailType: 'hiking', difficulty: null })).toBe('trail-marker/hiking/');
  });

  it('is read back into activity and difficulty', () => {
    expect(readMarkerImageName('trail-marker/alpine/EE')).toEqual({ activity: 'alpine', difficulty: 'EE' });
    expect(readMarkerImageName('trail-marker/hiking/')).toEqual({ activity: 'hiking', difficulty: '' });
  });

  it('is not a trail marker when it comes from somewhere else', () => {
    expect(readMarkerImageName('mountain-peak')).toBeNull();
    expect(readMarkerImageName('trail-marker/hiking')).toBeNull();
    expect(readMarkerImageName('trail-marker/hiking/E/extra')).toBeNull();
  });
});

describe('drawTrailMarker', () => {
  it('draws the white border, the difficulty color and the lines of the activity icon', () => {
    const drawing = fakeCanvas();

    const image = drawTrailMarker(TRAIL_MARKER_STYLE, 'alpine', 'EE');

    expect(image).toEqual({ width: MARKER_SIZE * MARKER_PIXEL_RATIO, height: MARKER_SIZE * MARKER_PIXEL_RATIO });
    expect(drawing.fills).toEqual(['#ffffff', TRAIL_MARKER_STYLE.difficulty.EE]);
    expect(drawing.strokes).toEqual(TRAIL_MARKER_STYLE.activity.alpine);
  });

  it('uses the "not graded" color without a known difficulty and no icon for an unknown activity', () => {
    const drawing = fakeCanvas();

    drawTrailMarker(TRAIL_MARKER_STYLE, 'kayak', '');

    expect(drawing.fills).toEqual(['#ffffff', TRAIL_MARKER_STYLE.ungraded]);
    expect(drawing.strokes).toEqual([]);
  });

  it('follows another style, e.g. one chosen by the user', () => {
    const drawing = fakeCanvas();
    const markerStyle = { difficulty: { T: '#111111' }, ungraded: '#999999', activity: { hiking: ['M1 1h2'] } };

    drawTrailMarker(markerStyle, 'hiking', 'T');

    expect(drawing.fills).toEqual(['#ffffff', '#111111']);
    expect(drawing.strokes).toEqual(['M1 1h2']);
  });
});
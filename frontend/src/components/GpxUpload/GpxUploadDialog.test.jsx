import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import GpxUploadDialog from './GpxUploadDialog.jsx';
import {
  completeTrailFromGpx,
  validateGpxFile,
} from '../../services/trailUploadsService.js';

if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
}

const authFetch = vi.fn();
vi.mock('../../context/useAuth.js', () => ({ useAuth: () => ({ authFetch }) }));
vi.mock('react-router-dom', () => ({
  Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a>,
}));
vi.mock('../../services/trailUploadsService.js', async (importOriginal) => ({
  ...(await importOriginal()),
  validateGpxFile: vi.fn(),
  completeTrailFromGpx: vi.fn(),
}));
vi.mock('../../utils/prepareTrailCover.js', () => ({ prepareTrailCover: async (file) => file }));
vi.mock('./GpxWaypointMap.jsx', () => ({ default: () => <div data-testid="gpx-map" /> }));

const SAMPLE_FEATURES = [
  {
    type: 'Feature',
    properties: { name: 'Pine Loop' },
    geometry: {
      type: 'LineString',
      coordinates: [[16.2, 39.3, 200], [16.21, 39.31, 260]],
    },
  },
];

function selectGpxFile(name = 'pine-loop.gpx') {
  const input = screen.getByLabelText('GPX files');
  const file = new File(['<gpx></gpx>'], name, { type: 'application/gpx+xml' });
  fireEvent.change(input, { target: { files: [file] } });
  return file;
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
});

describe('GpxUploadDialog', () => {
  it('shows timing preview for a new GPX trail before saving', async () => {
    validateGpxFile.mockResolvedValueOnce({
      type: 'FeatureCollection',
      features: SAMPLE_FEATURES,
      analysis: {
        timing: { hasTime: true, durationSec: 3120, durationMin: 52, avgSpeedKmh: 4.8, isEstimated: false },
        duplicate: null,
      },
    });

    render(<GpxUploadDialog onClose={vi.fn()} onSaved={vi.fn()} onShowTrail={vi.fn()} />);
    selectGpxFile();

    expect(await screen.findByText('Time from GPX')).toBeInTheDocument();
    expect(screen.getByText('0:52 h · 4.8 km/h')).toBeInTheDocument();
    expect(screen.getByLabelText('Trail name')).toHaveValue('Pine Loop');
  });

  it('sends the entered tags with a GPX upload', async () => {
    validateGpxFile.mockResolvedValueOnce({ features: SAMPLE_FEATURES });
    authFetch.mockResolvedValueOnce(SAMPLE_FEATURES[0]);
    const onSaved = vi.fn();
    render(<GpxUploadDialog onClose={vi.fn()} onSaved={onSaved} onShowTrail={vi.fn()} />);

    selectGpxFile();
    fireEvent.change(await screen.findByLabelText('Tags (optional)'), { target: { value: 'Sila, Weekend' } });
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'A trail in the woods' } });
    fireEvent.change(screen.getByLabelText('Difficulty'), { target: { value: 'E' } });
    fireEvent.change(screen.getByLabelText('Cover photo'), {
      target: { files: [new File(['jpeg'], 'cover.jpg', { type: 'image/jpeg' })] },
    });
    const save = screen.getByRole('button', { name: 'Save trail' });
    await waitFor(() => expect(save).toBeEnabled());
    fireEvent.click(save);

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [path, { body }] = authFetch.mock.calls[0];
    expect(path).toBe('/trails');
    expect(JSON.parse(body.get('tags'))).toEqual(['Sila', 'Weekend']);
  });

  it('skips the upload form for an existing trail and marks it as completed on confirmation', async () => {
    const onSaved = vi.fn();
    validateGpxFile.mockResolvedValueOnce({
      type: 'FeatureCollection',
      features: SAMPLE_FEATURES,
      analysis: {
        timing: { hasTime: false, durationSec: 4500, durationMin: 75, avgSpeedKmh: 3.9, isEstimated: true },
        duplicate: {
          trailId: 'trail-42',
          name: 'Lake Arvo Loop',
          difficulty: 'E',
          lengthM: 5000,
          alreadyCompleted: false,
          previousCompletion: null,
        },
      },
    });
    completeTrailFromGpx.mockResolvedValueOnce({
      trailId: 'trail-42',
      overwritten: false,
      pointsEarned: 60,
      level: 2,
      levelName: 'Hiker',
      levelUp: true,
      durationMin: 75,
      avgSpeedKmh: 3.9,
      isEstimated: true,
    });

    render(<GpxUploadDialog onClose={vi.fn()} onSaved={onSaved} onShowTrail={vi.fn()} />);
    const file = selectGpxFile();

    expect(await screen.findByText('Trail already exists: Lake Arvo Loop')).toBeInTheDocument();
    expect(screen.queryByLabelText('Trail name')).not.toBeInTheDocument();
    expect(screen.getByText('Estimated for your level')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mark as completed' }));

    await waitFor(() => expect(completeTrailFromGpx).toHaveBeenCalledWith(
      authFetch,
      'trail-42',
      file,
      { overwrite: false }
    ));
    expect(await screen.findByText(/Marked as completed \(\+60 pts\)/)).toBeInTheDocument();
    expect(screen.getByText(/Level up! You reached level 2 \(Hiker\)/)).toBeInTheDocument();
    expect(onSaved).toHaveBeenCalled();
  });

  it('asks whether to overwrite results when the duplicate trail was already completed', async () => {
    validateGpxFile.mockResolvedValueOnce({
      type: 'FeatureCollection',
      features: SAMPLE_FEATURES,
      analysis: {
        timing: { hasTime: true, durationSec: 2700, durationMin: 45, avgSpeedKmh: 5.2, isEstimated: false },
        duplicate: {
          trailId: 'trail-99',
          name: 'Monte Cocuzzo',
          difficulty: 'EE',
          lengthM: 6000,
          alreadyCompleted: true,
          previousCompletion: {
            durationMin: 60,
            durationSec: 3600,
            avgSpeedKmh: 4.0,
            isEstimated: true,
          },
        },
      },
    });
    completeTrailFromGpx.mockResolvedValueOnce({
      trailId: 'trail-99',
      overwritten: true,
      pointsEarned: 80,
      level: 2,
      levelName: 'Hiker',
      levelUp: false,
      durationMin: 45,
      avgSpeedKmh: 5.2,
      isEstimated: false,
    });

    render(<GpxUploadDialog onClose={vi.fn()} onSaved={vi.fn()} onShowTrail={vi.fn()} />);
    const file = selectGpxFile();

    expect(await screen.findByText('You already completed Monte Cocuzzo')).toBeInTheDocument();
    expect(screen.getByText('Previous result')).toBeInTheDocument();
    expect(screen.getByText('New GPX')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Overwrite results' }));

    await waitFor(() => expect(completeTrailFromGpx).toHaveBeenCalledWith(
      authFetch,
      'trail-99',
      file,
      { overwrite: true }
    ));
    expect(await screen.findByText(/Your hike results have been updated/)).toBeInTheDocument();
  });

  it('lets the user keep previous results without calling completeTrailFromGpx', async () => {
    validateGpxFile.mockResolvedValueOnce({
      type: 'FeatureCollection',
      features: SAMPLE_FEATURES,
      analysis: {
        timing: { hasTime: true, durationSec: 2700, durationMin: 45, avgSpeedKmh: 5.2, isEstimated: false },
        duplicate: {
          trailId: 'trail-99',
          name: 'Monte Cocuzzo',
          alreadyCompleted: true,
          previousCompletion: { durationMin: 60, avgSpeedKmh: 4.0, isEstimated: false },
        },
      },
    });

    render(<GpxUploadDialog onClose={vi.fn()} onSaved={vi.fn()} onShowTrail={vi.fn()} />);
    selectGpxFile();

    fireEvent.click(await screen.findByRole('button', { name: 'No, keep previous' }));
    expect(screen.getByText('Kept your previous hike results unchanged.')).toBeInTheDocument();
    expect(completeTrailFromGpx).not.toHaveBeenCalled();
  });
});

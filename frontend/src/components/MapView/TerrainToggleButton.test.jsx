
import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  cleanup,
  fireEvent,
  render,
} from '@testing-library/react';

import TerrainToggleButton from './TerrainToggleButton.jsx';

afterEach(() => {
  cleanup();
});

describe('TerrainToggleButton', () => {
  it('shows the 3D option when the map is in 2D mode', () => {
    const { getByRole } = render(
      <TerrainToggleButton is3D={false} onToggle={vi.fn()} />
    );

    const button = getByRole('button', {
      name: 'Switch to 3D terrain view',
    });

    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.querySelector('[data-active="true"]').textContent).toBe('2D');
  });

  it('shows the 2D option when the map is in 3D mode', () => {
    const { getByRole } = render(
      <TerrainToggleButton is3D onToggle={vi.fn()} />
    );

    const button = getByRole('button', {
      name: 'Switch to 2D map view',
    });

    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.querySelector('[data-active="true"]').textContent).toBe('3D');
  });

  it('calls onToggle when clicked', () => {
    const onToggle = vi.fn();

    const { getByRole } = render(
      <TerrainToggleButton is3D={false} onToggle={onToggle} />
    );

    const button = getByRole('button', {
      name: 'Switch to 3D terrain view',
    });

    fireEvent.click(button);

    expect(onToggle).toHaveBeenCalledTimes(1);
  });
});

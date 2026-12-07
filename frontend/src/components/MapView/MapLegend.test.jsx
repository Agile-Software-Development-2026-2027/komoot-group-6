import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import MapLegend from './MapLegend.jsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// matchMedia that answers like a screen of the given width
function screenWidth(width) {
  vi.stubGlobal('matchMedia', (query) => ({ matches: width >= Number(query.match(/\d+/)[0]) }));
}

it('lists the difficulties and the activities of the start points', () => {
  screenWidth(1280);

  render(<MapLegend />);

  const difficulties = within(screen.getByRole('list', { name: 'Difficulty' })).getAllByRole('listitem');
  expect(difficulties.map((item) => item.textContent)).toEqual([
    'Easy T',
    'Intermediate E',
    'Difficult EE',
    'Expert EEA',
    'Not graded',
  ]);
  const activities = within(screen.getByRole('list', { name: 'Activity' })).getAllByRole('listitem');
  expect(activities.map((item) => item.textContent)).toEqual(['Hiking', 'Alpine', 'Via ferrata', 'Trail running']);
});

it('opens and closes with the Legend button', () => {
  screenWidth(1280);
  render(<MapLegend />);

  const button = screen.getByRole('button', { name: 'Legend' });
  expect(button.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(button);
  expect(button.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByRole('list', { name: 'Difficulty' })).toBeNull();
  fireEvent.click(button);
  expect(screen.getByRole('list', { name: 'Difficulty' })).toBeTruthy();
});

it('starts closed on phones', () => {
  screenWidth(390);

  render(<MapLegend />);

  expect(screen.getByRole('button', { name: 'Legend' }).getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByRole('list', { name: 'Difficulty' })).toBeNull();
});

it('shows the colors and the icons of the style it receives', () => {
  screenWidth(1280);
  const markerStyle = {
    difficulty: { T: '#123456' },
    ungraded: '#999999',
    activity: { hiking: ['M1 1h2'], alpine: ['M2 2h3', 'M4 4v1'] },
  };

  render(<MapLegend markerStyle={markerStyle} />);

  const [easy] = within(screen.getByRole('list', { name: 'Difficulty' })).getAllByRole('listitem');
  expect(easy.querySelector('span').style.background).toBe('rgb(18, 52, 86)');
  const [, alpine] = within(screen.getByRole('list', { name: 'Activity' })).getAllByRole('listitem');
  expect(alpine.querySelector('span').style.background).toBe('rgb(153, 153, 153)');
  expect([...alpine.querySelectorAll('path')].map((path) => path.getAttribute('d'))).toEqual(['M2 2h3', 'M4 4v1']);
});
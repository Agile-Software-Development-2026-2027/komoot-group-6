
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import useMap3D from './useMap3D.js';
import { MAP_3D_SETTINGS } from '../config/map.config.js';

describe('useMap3D', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('starts in 2D mode', () => {
    const { result } = renderHook(() => useMap3D());

    expect(result.current.is3D).toBe(false);
    expect(result.current.maxPitch).toBe(0);
  });

  it('switches to 3D mode', () => {
    const { result } = renderHook(() => useMap3D());
    const map = { easeTo: vi.fn() };

    act(() => {
      result.current.toggle3D(map);
    });

    expect(result.current.is3D).toBe(true);
    expect(result.current.maxPitch).toBe(MAP_3D_SETTINGS.maxPitch);

    expect(map.easeTo).toHaveBeenCalledWith({
      pitch: MAP_3D_SETTINGS.pitch,
      bearing: 0,
      duration: MAP_3D_SETTINGS.transitionMs,
    });
  });

  it('switches back to 2D mode', () => {
    const { result } = renderHook(() => useMap3D());
    const map = { easeTo: vi.fn() };

    act(() => {
      result.current.toggle3D(map);
    });

    act(() => {
      result.current.toggle3D(map);
    });

    expect(result.current.is3D).toBe(false);
    expect(result.current.maxPitch).toBe(0);

    expect(map.easeTo).toHaveBeenLastCalledWith({
      pitch: 0,
      bearing: 0,
      duration: MAP_3D_SETTINGS.transitionMs,
    });
  });

  it('uses zero duration when reduced motion is preferred', () => {
    const matchMediaMock = vi.fn().mockReturnValue({
      matches: true,
    });

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: matchMediaMock,
    });

    const { result } = renderHook(() => useMap3D());
    const map = { easeTo: vi.fn() };

    act(() => {
      result.current.toggle3D(map);
    });

    expect(matchMediaMock).toHaveBeenCalledWith(
      '(prefers-reduced-motion: reduce)'
    );

    expect(map.easeTo).toHaveBeenCalledWith({
      pitch: MAP_3D_SETTINGS.pitch,
      bearing: 0,
      duration: 0,
    });
  });

  it('updates the state even when no map instance is provided', () => {
    const { result } = renderHook(() => useMap3D());

    act(() => {
      result.current.toggle3D(null);
    });

    expect(result.current.is3D).toBe(true);
    expect(result.current.maxPitch).toBe(MAP_3D_SETTINGS.maxPitch);
  });
});

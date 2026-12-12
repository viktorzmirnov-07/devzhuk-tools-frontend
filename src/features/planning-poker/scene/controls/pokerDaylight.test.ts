import { afterEach, expect, it, vi } from 'vitest';
import { followPokerDaylight, lowSun, pokerDaylight, windowDirection } from './pokerDaylight';
import { loadPokerLighting, pokerLightingPresets, savePokerLighting } from '../../model/pokerLighting';

afterEach(() => vi.useRealTimers());

it.each(pokerLightingPresets)('keeps the $label scene fixed across clock changes without a live timer', ({ id, hour }) => {
  vi.useFakeTimers();
  const apply = vi.fn();
  const stop = followPokerDaylight(apply, id);
  expect(apply).toHaveBeenCalledWith(pokerDaylight(hour));
  expect(vi.getTimerCount()).toBe(0);
  vi.advanceTimersByTime(8 * 60 * 60_000);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(apply).toHaveBeenCalledTimes(1);
  stop();
});

it('distinguishes morning and afternoon shafts of light from overhead noon', () => {
  const [morning, noon, afternoon] = pokerLightingPresets.map(preset => pokerDaylight(preset.hour));
  expect(windowDirection(morning).x).toBeGreaterThan(0);
  expect(windowDirection(afternoon).x).toBeLessThan(0);
  expect(lowSun(noon)).toBe(0);
  expect(lowSun(afternoon)).toBeGreaterThan(.5);
  expect(windowDirection(noon).y).toBeGreaterThan(windowDirection(afternoon).y);
});

it('stores a manual lighting choice in this tab and forgets it on returning to local time', () => {
  sessionStorage.clear();
  expect(loadPokerLighting()).toBe('local');
  savePokerLighting('sunset');
  expect(loadPokerLighting()).toBe('sunset');
  savePokerLighting('local');
  expect(loadPokerLighting()).toBe('local');
  expect(sessionStorage.length).toBe(0);
});

it('blends twilight on both horizons and crosses midnight continuously', () => {
  expect(pokerDaylight(12)).toMatchObject({ daylight: 1, dusk: 0 });
  expect(pokerDaylight(0)).toMatchObject({ daylight: 0, dusk: 0 });
  expect(pokerDaylight(24)).toEqual(pokerDaylight(0));
  expect(pokerDaylight(6).dusk).toBeCloseTo(1);
  expect(pokerDaylight(18).dusk).toBeCloseTo(1);
  expect(pokerDaylight(6).azimuth).toBeCloseTo(-pokerDaylight(18).azimuth);
});

it('uses local minutes, skips unchanged lighting and stops when the room closes', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 9, 1, 17, 59, 45));
  const apply = vi.fn();
  const stop = followPokerDaylight(apply);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(apply).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(60_000);
  expect(apply).toHaveBeenLastCalledWith(pokerDaylight(18));
  stop();
  vi.advanceTimersByTime(60_000);
  document.dispatchEvent(new Event('visibilitychange'));
  expect(apply).toHaveBeenCalledTimes(2);
});

import { afterEach, expect, it, vi } from 'vitest';
import { loadFridgeAccess, pillowSequence, saveFridgeAccess } from './pokerCabinet';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

it('recognizes the four taps per player, handles a false start and consumes a successful sequence', () => {
  const first = pillowSequence(), second = pillowSequence();
  expect(first('left')).toBe(false);
  expect(first('right')).toBe(false);
  expect(second('left')).toBe(false);
  expect(second('left')).toBe(false);
  expect(first('right')).toBe(false);
  for (const step of ['left', 'left', 'right', 'left'] as const) expect(first(step)).toBe(false);
  expect(first('left')).toBe(true);
  for (const step of ['right', 'left', 'left'] as const) expect(first(step)).toBe(false);
});

it('remembers the private fridge unlock and honors existing unlocks only', () => {
  expect(loadFridgeAccess()).toBe(false);
  localStorage.setItem('planning-poker.keepsake.v1', '{"code":"1337","unlocked":false}');
  expect(loadFridgeAccess()).toBe(false);
  localStorage.setItem('planning-poker.keepsake.v1', '{"code":"1337","unlocked":true}');
  expect(loadFridgeAccess()).toBe(true);
  localStorage.clear();
  saveFridgeAccess();
  expect(loadFridgeAccess()).toBe(true);
});

it('ignores malformed data and keeps the tab usable when persistence is denied', () => {
  localStorage.setItem('planning-poker.keepsake.v1', '{"code":"oops","unlocked":true}');
  expect(loadFridgeAccess()).toBe(false);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage disabled'); });
  expect(saveFridgeAccess).not.toThrow();
});

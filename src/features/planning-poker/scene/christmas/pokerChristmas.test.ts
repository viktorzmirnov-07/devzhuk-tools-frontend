import { afterEach, expect, it, vi } from 'vitest';
import { isPokerChristmas } from '../../model/pokerChristmas';
import { followPokerChristmas } from './pokerChristmas';

afterEach(() => vi.useRealTimers());

it.each([
  ['2026-12-14T21:59:59.999Z', false],
  ['2026-12-14T22:00:00.000Z', true],
  ['2027-01-01T00:00:00.000Z', true],
  ['2027-01-14T21:59:59.999Z', true],
  ['2027-01-14T22:00:00.000Z', false],
  ['2027-12-25T12:00:00.000Z', false],
] as const)('uses the Kyiv calendar for a one-off celebration at %s', (instant, expected) => {
  expect(isPokerChristmas(Date.parse(instant))).toBe(expected);
});

it('decorates an open room and removes everything a month later even without animation frames', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-14T21:59:59.999Z'));
  const remove = vi.fn(), decorate = vi.fn(() => remove), invalidate = vi.fn();
  const season = followPokerChristmas(decorate, invalidate);
  expect(decorate).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(season.isActive()).toBe(true);
  expect(decorate).toHaveBeenCalledOnce();
  // This spans more than the maximum delay of one browser timeout.
  vi.advanceTimersByTime(31 * 86_400_000 - 1);
  expect(remove).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(season.isActive()).toBe(false);
  expect(remove).toHaveBeenCalledOnce();
  expect(invalidate).toHaveBeenCalledTimes(2);
  expect(vi.getTimerCount()).toBe(0);
  season.dispose();
  expect(remove).toHaveBeenCalledOnce();
});

it('catches up when returning to a suspended tab and releases its listeners on exit', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-23T10:00Z'));
  const remove = vi.fn(), decorate = vi.fn(() => remove);
  const season = followPokerChristmas(decorate, vi.fn());
  document.dispatchEvent(new Event('visibilitychange'));
  expect(decorate).toHaveBeenCalledOnce();
  vi.setSystemTime(new Date('2027-01-19T10:00Z'));
  document.dispatchEvent(new Event('visibilitychange'));
  expect(remove).toHaveBeenCalledOnce();
  season.dispose();
  vi.setSystemTime(new Date('2026-12-25T10:00Z'));
  document.dispatchEvent(new Event('visibilitychange'));
  expect(decorate).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import SoloArcade from './SoloArcade';

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  vi.spyOn(crypto, 'getRandomValues').mockImplementation(array => {
    if (array instanceof Uint32Array) array[0] = 1;
    return array;
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const controls = () => screen.getByRole('group', { name: 'Arcade controls' });

it('preserves a solo game on zoom out, ignores hidden input and resumes in place', () => {
  const { rerender } = render(<SoloArcade game="snake" active />);
  press('Start game');
  tick(208 * 5);
  rerender(<SoloArcade game="snake" active={false} />);
  fireEvent.keyDown(controls(), { key: 'ArrowUp' });
  tick(10000);
  rerender(<SoloArcade game="snake" active />);
  press('Resume');
  tick(208);
  expect(screen.getAllByText('10')).toHaveLength(2);
  expect(localStorage.getItem('planning-poker.best.snake')).toBe('10');
  fireEvent.blur(window);
  tick(10000);
  expect(screen.getByRole('status')).toHaveTextContent('Paused');
  fireEvent.keyDown(controls(), { key: 'p' });
  tick(208 * 5);
  expect(screen.getByRole('status')).toHaveTextContent('Game over');
  press('Play again');
  expect(screen.getByText('10')).toBeVisible();
  expect(screen.getByText('0')).toBeVisible();
});

it('reports scores earned in each run independently of the saved browser best', () => {
  localStorage.setItem('planning-poker.best.snake', '100');
  const onScore = vi.fn();
  render(<SoloArcade game="snake" active onScore={onScore} />);
  press('Start game');
  tick(208 * 6);
  expect(onScore.mock.calls).toEqual([[10, 1, 'tttttt']]);
  tick(208 * 5);
  press('Play again');
  expect(onScore).toHaveBeenCalledTimes(1);
  tick(208 * 6);
  expect(onScore.mock.calls).toEqual([[10, 1, 'tttttt'], [10, 1, 'tttttt']]);
  expect(crypto.getRandomValues).toHaveBeenCalledTimes(2);
  expect(localStorage.getItem('planning-poker.best.snake')).toBe('100');
});

it('pauses for the leaderboard and reports only new points on resume', () => {
  const onScore = vi.fn();
  const view = (active: boolean) => <StrictMode>
    <SoloArcade game="blocks" active={active} onScore={(...args) => onScore(...args)} />
  </StrictMode>;
  const { rerender } = render(view(true));
  press('Start game');
  press('Drop');
  rerender(view(false));
  tick(60000);
  rerender(view(true));
  expect(screen.getByRole('status')).toHaveTextContent('Paused');
  press('Resume');
  expect(onScore.mock.calls).toEqual([[3, 1, 'x']]);
  press('Drop');
  expect(onScore.mock.calls).toEqual([[3, 1, 'x'], [5, 1, 'xx']]);
  expect(crypto.getRandomValues).toHaveBeenCalledTimes(1);
});

it('keeps linked scores separate from other people using the same browser', () => {
  localStorage.setItem('planning-poker.best.blocks', '100');
  const { rerender } = render(<SoloArcade game="blocks" active accountBest={0} />);
  expect(screen.queryByText('100')).toBeNull();
  press('Start game');
  press('Drop');
  expect(screen.getAllByText('3')).toHaveLength(2);
  rerender(<SoloArcade game="blocks" active accountBest={25} />);
  expect(screen.getByText('25')).toBeVisible();
  expect(localStorage.getItem('planning-poker.best.blocks')).toBe('100');
});

it('freezes on tab hide and does not keep a timer alive after exiting the room', () => {
  const { unmount } = render(<SoloArcade game="snake" active />);
  const before = vi.getTimerCount();
  press('Start game');
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  fireEvent(document, new Event('visibilitychange'));
  tick(10000);
  expect(screen.getByRole('status')).toHaveTextContent('Paused');
  unmount();
  expect(vi.getTimerCount()).toBeLessThanOrEqual(before);
});

it('supports drop by button or keyboard and does not change poker controls while paused', () => {
  render(<SoloArcade game="blocks" active />);
  press('Start game');
  press('Rotate');
  press('Left');
  fireEvent.keyDown(controls(), { code: 'Space', key: ' ' });
  expect(screen.getAllByText('3')).toHaveLength(2);
  press('Drop');
  press('Pause game');
  const best = localStorage.getItem('planning-poker.best.blocks');
  expect(Number(best)).toBeGreaterThan(3);
  fireEvent.keyDown(controls(), { code: 'Space', key: ' ' });
  tick(60000);
  expect(localStorage.getItem('planning-poker.best.blocks')).toBe(best);
  expect(screen.getByRole('status')).toHaveTextContent('Paused');
  expect(localStorage.getItem('planning-poker.best.snake')).toBeNull();
});

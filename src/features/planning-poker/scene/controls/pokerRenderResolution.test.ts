import { expect, it, vi } from 'vitest';
import { createPokerRenderResolution } from './pokerRenderResolution';

it('resizes a fullscreen display at native resolution and bounds high-DPI buffers', () => {
  const setBuffer = vi.fn();
  const quality = createPokerRenderResolution(8_294_400, 8192, setBuffer);
  quality.resize(1440, 800, 1);
  quality.resize(2560, 1313, 1);
  expect(setBuffer).toHaveBeenLastCalledWith(2560, 1313, 1);
  quality.resize(1440, 800, 2);
  expect(setBuffer).toHaveBeenLastCalledWith(1440, 800, 2);
  quality.resize(3840, 2160, 2);
  expect(setBuffer).toHaveBeenLastCalledWith(3840, 2160, 1);
});

it('uses cheaper motion frames only under sustained pressure and restores the full pixel ratio at rest', () => {
  const setBuffer = vi.fn();
  const quality = createPokerRenderResolution(4_194_304, 8192, setBuffer);
  quality.resize(390, 627, 3);
  for (let ms = 0; ms < 500; ms += 70) quality.frame(ms, false);
  expect(setBuffer).toHaveBeenCalledTimes(1);
  for (let ms = 500; ms <= 2000; ms += 50) quality.frame(ms, true);
  expect(setBuffer).toHaveBeenLastCalledWith(390, 627, 1);
  expect(quality.needsRestFrame).toBe(true);
  quality.frame(2360, false);
  expect(setBuffer).toHaveBeenLastCalledWith(390, 627, 3);
  expect(quality.needsRestFrame).toBe(false);
});

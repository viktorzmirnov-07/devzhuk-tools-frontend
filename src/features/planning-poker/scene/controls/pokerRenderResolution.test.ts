import { expect, it, vi } from 'vitest';
import { createPokerRenderResolution, pokerGraphics } from './pokerRenderResolution';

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
  expect(setBuffer).toHaveBeenLastCalledWith(390, 627, 360 / 390);
  expect(quality.needsRestFrame).toBe(true);
  quality.frame(2360, false);
  expect(setBuffer).toHaveBeenLastCalledWith(390, 627, 3);
  expect(quality.needsRestFrame).toBe(false);
});

it('adapts a struggling 1x laptop without lowering explicit quality choices', () => {
  for (const adaptive of [true, false]) {
    const setBuffer = vi.fn();
    const resolution = createPokerRenderResolution(4_194_304, 8192, setBuffer, adaptive);
    resolution.resize(1440, 900, 1);
    for (let i = 0; i < 18; i++) resolution.frame(i * 42, true);
    expect(setBuffer).toHaveBeenLastCalledWith(1440, 900, adaptive ? .72 : 1);
    resolution.frame(1200, false);
    expect(setBuffer).toHaveBeenLastCalledWith(1440, 900, 1);
  }
});

it('spends fewer pixels and shadow passes on mobile and in performance mode', () => {
  const auto = pokerGraphics('auto', true);
  expect(auto.pixels).toBeLessThan(pokerGraphics('auto', false).pixels);
  expect(pokerGraphics('performance', false).shadowInterval).toBeGreaterThan(auto.shadowInterval);
  expect(pokerGraphics('high', true).shadowSize).toBeGreaterThan(pokerGraphics('balanced', true).shadowSize);
});

it('ignores isolated late draws, tab suspension and intentional idle delays', () => {
  const setBuffer = vi.fn();
  const resolution = createPokerRenderResolution(4_194_304, 8192, setBuffer);
  resolution.resize(1440, 900, 2);
  let time = 0;
  for (const overrun of [15, 230, 16, 55, 55, 55, 55, 45000, 55, 55, 55, 55, 10]) {
    time += 62.5 + overrun;
    resolution.frame(time, false, overrun);
  }
  expect(setBuffer).toHaveBeenCalledTimes(1);
});

it('lowers only auto quality on sustained idle pressure and recovers after a stable interval', () => {
  for (const adaptive of [true, false]) {
    const setBuffer = vi.fn();
    const resolution = createPokerRenderResolution(4_194_304, 8192, setBuffer, adaptive);
    resolution.resize(1280, 800, 2);
    for (let i = 1; i <= 5; i++) resolution.frame(i * 125, false, 62.5);
    expect(setBuffer).toHaveBeenLastCalledWith(1280, 800, adaptive ? 1.52 : 2);
    expect(resolution.needsRestFrame).toBe(false);
    for (let i = 0; i < 150; i++) resolution.frame(705 + i * 80, false, 17.5);
    expect(setBuffer).toHaveBeenCalledTimes(adaptive ? 2 : 1);
    resolution.frame(12705, false, 17.5);
    expect(setBuffer).toHaveBeenLastCalledWith(1280, 800, 2);
  }
});

it('can reduce the automatic budget even when a 4K monitor starts below a 1x render scale', () => {
  const setBuffer = vi.fn();
  const resolution = createPokerRenderResolution(4_194_304, 8192, setBuffer);
  resolution.resize(3840, 2160, 1);
  const initial = setBuffer.mock.calls[0][2];
  for (let i = 0; i < 18; i++) resolution.frame(i * 42, true);
  expect(setBuffer).toHaveBeenLastCalledWith(3840, 2160, initial * .72);
  resolution.frame(1200, false);
  expect(setBuffer).toHaveBeenLastCalledWith(3840, 2160, initial);
});

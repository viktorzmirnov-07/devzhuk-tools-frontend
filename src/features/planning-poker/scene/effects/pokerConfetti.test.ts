import { Matrix4, Scene } from 'three';
import { expect, it, onTestFinished, vi } from 'vitest';
import { createConfetti } from './pokerConfetti';

it('keeps an event alive when its first frame precedes receipt and stops exactly at four seconds', () => {
  const burst = createConfetti();
  onTestFinished(burst.dispose);
  expect(burst.update(90, false)).toBe(Infinity);
  expect(burst.mesh.visible).toBe(false);
  burst.start(100);
  expect(burst.update(96, false)).toBe(4000);
  expect(burst.mesh.visible).toBe(true);
  expect(burst.update(4099, false)).toBe(1);
  expect(burst.update(4100, false)).toBe(Infinity);
  expect(burst.mesh.visible).toBe(false);
  burst.start(4600);
  expect(burst.update(4700, false)).toBe(3900);
  expect(burst.mesh.visible).toBe(true);
});

it('reconstructs the same moving burst from a late poll without replaying earlier frames', () => {
  const live = createConfetti(), late = createConfetti();
  onTestFinished(() => { live.dispose(); late.dispose(); });
  live.start(1000);
  live.update(1200, false);
  const early = live.mesh.instanceMatrix.array.slice();
  live.update(2200, false);
  expect(live.mesh.instanceMatrix.array).not.toEqual(early);
  late.start(8500 - 1200);
  expect(late.update(8500, false)).toBe(2800);
  expect(late.mesh.instanceMatrix.array).toEqual(live.mesh.instanceMatrix.array);
});

it('holds one visible pose for reduced motion while the remaining lifetime counts down', () => {
  const burst = createConfetti();
  onTestFinished(burst.dispose);
  burst.start(100);
  expect(burst.update(100, true)).toBe(4000);
  const still = burst.mesh.instanceMatrix.array.slice();
  expect(burst.mesh.visible).toBe(true);
  expect(new Matrix4().fromArray(still).determinant()).toBeGreaterThan(0);
  expect(burst.update(3500, true)).toBe(600);
  expect(burst.mesh.instanceMatrix.array).toEqual(still);
  expect(burst.update(4100, true)).toBe(Infinity);
  expect(burst.mesh.visible).toBe(false);
});

it('detaches the effect and releases its instance buffer, geometry and material', () => {
  const burst = createConfetti();
  const scene = new Scene();
  scene.add(burst.mesh);
  const buffer = vi.spyOn(burst.mesh, 'dispose');
  const geometry = vi.spyOn(burst.mesh.geometry, 'dispose');
  const material = vi.spyOn(burst.mesh.material, 'dispose');
  burst.dispose();
  expect(burst.mesh.parent).toBeNull();
  expect(buffer).toHaveBeenCalledOnce();
  expect(geometry).toHaveBeenCalledOnce();
  expect(material).toHaveBeenCalledOnce();
});

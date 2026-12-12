import { BoxGeometry, Group, Mesh, PerspectiveCamera, Scene, Texture, Vector3 } from 'three';
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import { createPropPicker } from '../controls/pokerRoomPicking';
import { releaseMeshes } from '../materials/pokerMaterials';
import { addPokerKitchen } from './pokerKitchen';

const noop = () => {};
beforeEach(() => {
  const gradient = () => ({ addColorStop: noop });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    createLinearGradient: gradient, createRadialGradient: gradient,
    arc: noop, beginPath: noop, fill: noop, fillRect: noop, fillText: noop, lineTo: noop,
    moveTo: noop, roundRect: noop, scale: noop, stroke: noop, strokeRect: noop, translate: noop,
  } as unknown as CanvasRenderingContext2D);
});
afterEach(() => vi.restoreAllMocks());

const setup = () => {
  const scene = new Scene();
  const west = new Group();
  west.rotation.y = Math.PI / 2;
  scene.add(west);
  const { fridge } = addPokerKitchen(west, new Texture());
  const door = scene.getObjectByName('Refrigerator door')!;
  onTestFinished(() => releaseMeshes(scene));
  return { scene, west, fridge, door };
};

it('allows pressing the fridge through its notice and handle, but not through other objects or a hidden wall', () => {
  const { scene, west, fridge } = setup();
  const camera = new PerspectiveCamera(38, 1, .1, 50);
  const pick = createPropPicker(scene, camera, [{ mesh: fridge.hit, activate: noop }]);
  const normal = fridge.target.getWorldDirection(new Vector3());
  expect(normal.x).toBeCloseTo(1);
  for (const width of [4, 12]) {
    west.position.x = -width;
    const center = fridge.target.getWorldPosition(new Vector3());
    camera.position.copy(center).addScaledVector(normal, 2.4);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    for (const [x, y] of [[0, 0], [.05, .23], [-.325, -.16], [-.325, -.9]]) {
      const point = fridge.target.localToWorld(new Vector3(x, y, .115)).project(camera);
      expect(pick(point.x, point.y)?.mesh).toBe(fridge.hit);
    }
  }
  west.visible = false;
  expect(pick(0, 0)).toBeNull();
  west.visible = true;
  const blocker = new Mesh(new BoxGeometry(.2, .2, .2));
  blocker.position.copy(camera.position).addScaledVector(normal, -1.5);
  scene.add(blocker);
  scene.updateMatrixWorld();
  expect(pick(0, 0)).toBeNull();
});

it('lazily builds the rat, reverses door travel smoothly and sleeps when closed', () => {
  const { scene, fridge, door } = setup();
  const sign = scene.getObjectByName('Out of order fridge sign')!;
  const before = sign.getWorldPosition(new Vector3());
  expect(fridge.update(false, 0, false)).toBe(false);
  expect(scene.getObjectByName('Rat')).toBeUndefined();
  expect(fridge.update(true, 200, false)).toBe(true);
  expect(fridge.update(true, 675, false)).toBe(true);
  const halfway = door.rotation.y;
  expect(halfway).toBeGreaterThan(0);
  expect(sign.getWorldPosition(new Vector3()).distanceTo(before)).toBeGreaterThan(.1);
  const rat = scene.getObjectByName('Rat')!;
  const initialScale = rat.scale.y;
  expect(fridge.update(false, 675, false)).toBe(true);
  expect(door.rotation.y).toBeCloseTo(halfway);
  expect(fridge.update(false, 1400, false)).toBe(false);
  expect(door.rotation.y).toBe(0);
  expect(scene.getObjectByName('Refrigerator interior')!.visible).toBe(false);
  expect(fridge.update(true, 1700, false)).toBe(true);
  expect(fridge.update(true, 3000, false)).toBe(true);
  expect(door.rotation.y).toBeGreaterThan(Math.PI / 2);
  expect(scene.getObjectByName('Rat')).toBe(rat);
  expect(rat.scale.y).not.toBe(initialScale);
});

it('opens immediately and holds a single still scene with reduced motion', () => {
  const { scene, fridge, door } = setup();
  expect(fridge.update(true, 10, true)).toBe(false);
  expect(door.rotation.y).toBeGreaterThan(Math.PI / 2);
  const whiskers = scene.getObjectByName('Whiskers')!;
  const start = whiskers.position.clone();
  expect(fridge.update(true, 9000, true)).toBe(false);
  expect(whiskers.position).toEqual(start);
  expect(fridge.update(false, 9200, true)).toBe(false);
  expect(door.rotation.y).toBe(0);
  expect(scene.getObjectByName('Refrigerator interior')!.visible).toBe(false);
});

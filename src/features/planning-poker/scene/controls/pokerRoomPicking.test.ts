import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { bindPropPointer, createPropPicker } from './pokerRoomPicking';

it('picks the visible lever book and respects walls and objects in front of the shelf', () => {
  const scene = new Scene(), wall = new Group();
  const camera = new PerspectiveCamera(50, 1, .1, 20);
  camera.position.z = 4;
  camera.setViewOffset(400, 400, 0, 50, 400, 400);
  camera.updateMatrixWorld();
  const material = new MeshBasicMaterial();
  const book = new Mesh(new BoxGeometry(.8, .8, .1), material);
  const picture = new Mesh(new PlaneGeometry(1, 1), material);
  picture.position.x = 1.5;
  wall.add(book, picture);
  scene.add(wall);
  const blocker = new Group();
  blocker.add(new Mesh(new BoxGeometry(.25, 1, .2), material));
  blocker.position.z = 1;
  scene.add(blocker);
  scene.updateMatrixWorld();
  const lever = { mesh: book, activate: vi.fn() };
  const pick = createPropPicker(scene, camera, [lever]);
  const at = (x: number) => {
    const projected = new Vector3(x, 0, .06).project(camera);
    return pick(projected.x, projected.y);
  };
  expect(at(0)).toBeNull();
  expect(at(.36)).toBe(lever);
  expect(at(1.5)).toBeNull();
  blocker.visible = false;
  expect(at(0)).toBe(lever);
  wall.visible = false;
  expect(at(0)).toBeNull();
  picture.geometry.dispose(); book.geometry.dispose(); material.dispose();
  blocker.children.forEach(child => (child as Mesh).geometry.dispose());
});

it('pulls the lever once per tap and rejects drags, pinches, cancellation and other targets', () => {
  const canvas = document.createElement('canvas');
  const open = vi.fn();
  const lever = { mesh: new Mesh(), activate: open };
  const windowPane = { mesh: lever.mesh, doubleTap: true, activate: vi.fn() };
  const dispose = bindPropPointer(canvas, x => x < 30 ? lever : x < 42 ? windowPane : null);
  const pointer = (type: string, x: number, id = 1, button = 0) =>
    canvas.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: 0, button }));
  pointer('pointerdown', 12); pointer('pointerup', 14);
  expect(open).toHaveBeenCalledTimes(1);
  pointer('pointerdown', 12); pointer('pointermove', 21); pointer('pointermove', 12); pointer('pointerup', 12);
  pointer('pointerdown', 12); pointer('pointerdown', 18, 2); pointer('pointerup', 18, 2); pointer('pointerup', 12);
  pointer('pointerdown', 12); pointer('pointercancel', 12); pointer('pointerup', 12);
  pointer('pointerdown', 12, 1, 2); pointer('pointerup', 12, 1, 2);
  pointer('pointerdown', 29); pointer('pointerup', 32);
  expect(open).toHaveBeenCalledTimes(1);
  pointer('pointerdown', 45); pointer('pointerup', 45);
  expect(open).toHaveBeenCalledTimes(1);
  pointer('pointerdown', 20); pointer('pointerup', 20);
  expect(open).toHaveBeenCalledTimes(2);
  pointer('pointerdown', 35); pointer('pointerup', 35);
  expect(windowPane.activate).not.toHaveBeenCalled();
  pointer('lostpointercapture', 35);
  pointer('pointerdown', 36); pointer('pointerup', 36);
  expect(windowPane.activate).toHaveBeenCalledTimes(1);
  pointer('pointerdown', 35); pointer('pointerup', 35);
  pointer('pointerdown', 35); pointer('pointermove', 48); pointer('pointerup', 35);
  pointer('pointerdown', 35); pointer('pointerup', 35);
  expect(windowPane.activate).toHaveBeenCalledTimes(1);
  dispose();
  pointer('pointerdown', 20); pointer('pointerup', 20);
  expect(open).toHaveBeenCalledTimes(2);
});

it('keeps the normal cursor and skips hit tests on hover while double clicks still work', () => {
  const canvas = document.createElement('canvas');
  canvas.style.cursor = 'grab';
  const prop = { mesh: new Mesh(), doubleTap: true, activate: vi.fn() };
  const pick = vi.fn(() => prop);
  const dispose = bindPropPointer(canvas, pick);
  const pointer = (type: string, pointerType = 'mouse') => canvas.dispatchEvent(
    new PointerEvent(type, { pointerId: 1, pointerType, clientX: 100, button: 0 }));
  for (const device of ['mouse', 'pen', 'touch']) pointer('pointermove', device);
  expect(pick).not.toHaveBeenCalled();
  pointer('pointerdown'); pointer('pointerup');
  expect(prop.activate).not.toHaveBeenCalled();
  pointer('pointermove');
  pointer('pointerdown'); pointer('pointerup');
  expect(prop.activate).toHaveBeenCalledOnce();
  expect(pick).toHaveBeenCalledTimes(4);
  expect(canvas).not.toHaveAttribute('title');
  expect(canvas.style.cursor).toBe('grab');
  dispose();
});

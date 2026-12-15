import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { createPokerCamera, tableViewHeight } from './pokerCamera';
import { baseTableHalfWidth, dealerZ, floorHeight } from '../environment/pokerFurniture';

const canvas = document.createElement('canvas');
Object.defineProperty(canvas, 'clientHeight', { value: 600 });
canvas.setPointerCapture = vi.fn();
canvas.releasePointerCapture = vi.fn();
canvas.hasPointerCapture = () => false;
const camera = new PerspectiveCamera();
let input: ReturnType<typeof createPokerCamera>;

const mount = (frameTree?: () => boolean) => {
  document.body.append(canvas);
  input = createPokerCamera(camera, canvas, document.createElement('div'), () => {}, undefined, frameTree);
  input.resize(800, 600);
};

const pointer = (type: string, pointerType: string, x: number, y: number, pointerId = 1) => {
  canvas.dispatchEvent(new PointerEvent(type, {
    bubbles: true, pointerId, pointerType, clientX: x, clientY: y, button: 0,
  }));
};

const drag = (pointerType: string, dx: number, dy: number) => {
  pointer('pointerdown', pointerType, 200, 200);
  pointer('pointermove', pointerType, 200 + dx, 200 + dy);
  pointer('pointerup', pointerType, 200 + dx, 200 + dy);
};

afterEach(() => {
  input.dispose();
  canvas.remove();
});

it.each([false, true])('shows the soundstage and restores the previous view (first person %s)', firstPerson => {
  mount();
  input.setSeat(new Vector3(-2, 1.24, 0));
  input.setFirstPerson(firstPerson);
  drag('mouse', 24, 10);
  const position = camera.position.clone(), orientation = camera.quaternion.clone(), fov = camera.fov;
  input.viewSet(true, 100, false);
  expect(input.advanceCamera(360, false)).toBe(true);
  expect(input.advanceCamera(800, false)).toBe(false);
  const target = new Vector3(0, 1.22, 4.35).sub(camera.position).normalize();
  expect(camera.getWorldDirection(new Vector3()).dot(target)).toBeCloseTo(1, 5);
  input.viewSet(false, 900, true);
  expect(camera.position.distanceTo(position)).toBeLessThan(.00001);
  expect(camera.quaternion.angleTo(orientation)).toBeLessThan(.00001);
  expect(camera.fov).toBeCloseTo(fov);
});

it.each(['mouse', 'touch'])('lowers the orbit on a downward %s drag and preserves horizontal and first-person look', pointerType => {
  mount();
  const start = camera.position.clone();
  drag(pointerType, 0, 6);
  expect(camera.position.y).toBeLessThan(start.y);
  drag(pointerType, 0, -6);
  expect(camera.position.y).toBeCloseTo(start.y);
  const azimuth = () => Math.atan2(camera.position.x, camera.position.z);
  const startingAzimuth = azimuth();
  drag(pointerType, 18, 0);
  expect(azimuth()).toBeGreaterThan(startingAzimuth);
  drag(pointerType, -18, 0);
  expect(azimuth()).toBeCloseTo(startingAzimuth);

  input.setSeat(new Vector3(0, 2, -3));
  input.setFirstPerson(true);
  const look = () => camera.getWorldDirection(new Vector3());
  const initialLook = look();
  drag(pointerType, 18, 18);
  expect(look().x).toBeGreaterThan(initialLook.x);
  expect(look().y).toBeGreaterThan(initialLook.y);
  drag(pointerType, -18, -18);
  expect(look().distanceTo(initialLook)).toBeLessThan(.000001);
});

it('keeps the orbit above the floor while allowing an overhead view', () => {
  mount();
  const target = new Vector3(0, tableViewHeight, 0);
  const elevation = () => MathUtils.radToDeg(Math.asin(camera.position.clone().sub(target).normalize().y));
  drag('mouse', 0, 600);
  expect(elevation()).toBeCloseTo(5);
  input.zoomBy(.01);
  expect(camera.position.y).toBeGreaterThan(.75);
  drag('mouse', 0, -600);
  expect(elevation()).toBeCloseTo(90);
});

it('lets a seated player look up at the scoreboard above the adjacent rail', () => {
  mount();
  input.setSeat(new Vector3(.72, 1.21, -.90));
  input.setFirstPerson(true);
  drag('touch', 0, 440);
  expect(camera.getWorldDirection(new Vector3()).y).toBeGreaterThan(.98);
});

it('retains orbit pinch zoom and resumes one-finger rotation without jumping', () => {
  mount();
  const target = new Vector3(0, tableViewHeight, 0);
  const startDirection = camera.position.clone().sub(target).normalize();
  const startDistance = camera.position.distanceTo(target);
  pointer('pointerdown', 'touch', 200, 200);
  pointer('pointerdown', 'touch', 250, 200, 2);
  pointer('pointermove', 'touch', 300, 200, 2);
  expect(camera.position.distanceTo(target)).toBeLessThan(startDistance);
  expect(camera.position.clone().sub(target).normalize().distanceTo(startDirection)).toBeLessThan(.000001);
  pointer('pointerup', 'touch', 200, 200);
  const heightAfterZoom = camera.position.y;
  pointer('pointermove', 'touch', 300, 210, 2);
  expect(camera.position.y).toBeLessThan(heightAfterZoom);
  pointer('pointerup', 'touch', 300, 210, 2);
});

it('frames the Christmas tree on a phone and preserves an orbit chosen by the player', () => {
  let winter = true;
  mount(() => winter);
  input.resize(390, 650, 118, 12, baseTableHalfWidth, true);
  camera.updateMatrixWorld();
  const star = new Vector3(2.70, floorHeight + 2.32, -2.65).project(camera);
  expect(Math.abs(star.x)).toBeLessThan(.96);
  expect(Math.abs(star.y)).toBeLessThan(.96);
  drag('mouse', 35, 7);
  const preferred = camera.getWorldDirection(new Vector3());
  winter = false;
  input.resize(412, 700, 118, 12, baseTableHalfWidth, true);
  expect(camera.getWorldDirection(new Vector3()).distanceTo(preferred)).toBeLessThan(.000001);
});

it('frames an expanded table lengthwise in portrait and keeps a player’s chosen angle when another leaf opens', () => {
  mount();
  const target = new Vector3(0, tableViewHeight, 0);
  const direction = () => camera.position.clone().sub(target).normalize();
  input.resize(390, 650, 118, 12, 3.55);
  expect(direction().x).toBeGreaterThan(direction().z);
  const view = direction();
  input.setSeat(new Vector3(-3.7, 1.25, .47));
  input.setFirstPerson(true);
  input.resize(1366, 720, 118, 12, 3.55);
  input.setFirstPerson(false);
  expect(direction().z).toBeGreaterThan(direction().x);
  expect(direction().distanceTo(view)).toBeGreaterThan(.5);
  expect(camera.getWorldDirection(new Vector3()).dot(direction())).toBeCloseTo(-1);

  drag('mouse', 32, -8);
  const preferred = direction();
  input.resize(390, 650, 118, 12, 4.5);
  expect(direction().distanceTo(preferred)).toBeLessThan(.000001);
});

it('frames the occupied end chairs up close and widens the orbit when a long side fills', () => {
  mount();
  const target = new Vector3(0, tableViewHeight, 0);
  input.resize(1366, 720, 148, 12, baseTableHalfWidth, true);
  const near = camera.position.distanceTo(target);
  camera.updateMatrixWorld();
  const points = [
    new Vector3(0, floorHeight + 1.36, dealerZ + .25),
    new Vector3(0, floorHeight, dealerZ - .25),
  ];
  for (const side of [-1, 1]) for (const y of [floorHeight, 1.55]) {
    points.push(new Vector3(side * (baseTableHalfWidth + .46), y, .27));
  }
  for (const point of points) {
    point.project(camera);
    expect(Math.abs(point.x)).toBeLessThan(1);
    expect(point.y).toBeLessThan(1);
    expect(point.y).toBeGreaterThan(-1 + 2 * 148 / 720);
  }
  input.resize(1366, 720, 148, 12, baseTableHalfWidth, false);
  expect(camera.position.distanceTo(target)).toBeGreaterThan(near * 1.15);
});

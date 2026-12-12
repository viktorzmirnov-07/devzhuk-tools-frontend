import { Group, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { arcadePrintHeight, arcadePrintWidth } from '../environment/pokerEnvironment';
import { createArcadeCamera } from './pokerArcadeCamera';

const mount = () => {
  const table = new PerspectiveCamera(43, 16 / 9, .02, 75);
  table.position.set(1, 4, 6);
  table.lookAt(0, 1.26, 0);
  table.setViewOffset(1280, 720, 0, 64, 1280, 720);
  const rail = new Group();
  rail.position.set(-3.26, 1.62, 3.459);
  rail.rotation.y = Math.PI;
  const frames = { blocks: new Mesh(), snake: new Mesh(), 'tic-tac-toe': new Mesh() };
  Object.values(frames).forEach((frame, i) => {
    frame.position.x = (i - 1) * .68;
    rail.add(frame);
  });
  const viewport = document.createElement('div');
  const arcade = createArcadeCamera(table, frames, factor => { rail.scale.y = factor; }, viewport);
  const css = (dimension: string) => parseFloat(viewport.style.getPropertyValue('--arcade-' + dimension));
  return { arcade, table, rail, frames, css };
};

it('projects the print onto the game surface on desktop, portrait phones and short landscape screens', () => {
  const { arcade, rail, frames, css } = mount();
  arcade.focus('tic-tac-toe', 0);
  for (const [width, height] of [[1280, 720], [330, 690], [844, 320], [1920, 1080]]) {
    const view = arcade.update(500, false, width, height);
    view.updateMatrixWorld();
    expect(arcade.moving).toBe(false);
    expect(css('width')).toBeLessThan(width);
    expect(css('height')).toBeLessThan(height);
    // The print sits 2 mm behind the clickable plane, underneath the HTML game.
    for (const side of [-1, 1]) {
      const corner = new Vector3(side * arcadePrintWidth / 2, side * arcadePrintHeight / 2, -.002);
      frames['tic-tac-toe'].localToWorld(corner).project(view);
      expect(Math.abs(corner.x * width - side * css('width')) / 2).toBeLessThan(1);
      expect(Math.abs(corner.y * height - side * css('height')) / 2).toBeLessThan(1);
    }
    // The gallery moves with a wider table without requiring the game to reopen.
    rail.position.x -= 2;
  }
});

it('eases from the offset table shot and back without changing its pose or projection', () => {
  const { arcade, table, rail } = mount();
  const before = table.clone();
  const update = (now: number) => arcade.update(now, false, 1280, 720);
  expect(update(0)).toBe(table);
  arcade.focus('blocks', 100);
  const start = update(100);
  expect(start.position).toEqual(table.position);
  expect(start.projectionMatrix).toEqual(table.projectionMatrix);
  const halfway = update(340).position.clone();
  expect(arcade.moving).toBe(true);
  const end = update(580);
  expect(arcade.moving).toBe(false);
  expect(halfway.distanceTo(table.position)).toBeGreaterThan(0);
  expect(halfway.distanceTo(table.position)).toBeCloseTo(halfway.distanceTo(end.position));
  expect(end.view?.offsetY).toBe(0);
  arcade.focus(null, 600);
  expect(update(840).position.distanceTo(halfway)).toBeLessThan(.0001);
  expect(update(1080)).toBe(table);
  expect(rail.scale.y).toBe(1);
  expect(table.position).toEqual(before.position);
  expect(table.quaternion.angleTo(before.quaternion)).toBeLessThan(.0001);
  expect(table.projectionMatrix).toEqual(before.projectionMatrix);
});

it('skips both transitions for reduced motion and returns to the latest seat', () => {
  const { arcade, table, rail } = mount();
  arcade.focus('snake', 90);
  const view = arcade.update(90, true, 330, 690);
  expect(view).not.toBe(table);
  expect(arcade.moving).toBe(false);
  expect(rail.scale.y).toBeGreaterThan(1);
  table.position.set(-2, 1.24, 0);
  table.lookAt(2, 1.24, 0);
  arcade.focus(null, 100);
  expect(arcade.update(100, true, 330, 690)).toBe(table);
  expect(arcade.moving).toBe(false);
  expect(rail.scale.y).toBe(1);
  expect(table.position.x).toBe(-2);
});

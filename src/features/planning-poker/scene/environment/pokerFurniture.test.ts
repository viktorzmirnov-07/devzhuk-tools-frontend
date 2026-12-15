import { BoxGeometry, CylinderGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  Object3D, PerspectiveCamera, Scene, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { dealerZ, drinkPlace, floorHeight, positionSeat, seatCard, tableHalfDepth, tableHalfWidth } from './pokerFurniture';
import { cardLength, cardWidth } from '../props/pokerPlayingPieces';
import { createSeatFurnitureBatches, PokerAvatar } from '../avatars/pokerAvatar';

it('batches only opaque seat furniture in a full-table view and restores the individual meshes in close views', () => {
  const scene = new Scene(), chair = new Group();
  chair.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial()));
  const contact = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ transparent: true }));
  contact.name = 'contact shadow';
  chair.add(contact);
  const furniture = { chair, coaster: new Mesh(new CylinderGeometry(), new MeshStandardMaterial()) };
  const actors = [-2, 2].map(x => {
    const actor = new PokerAvatar(scene, furniture);
    actor.position.x = x;
    return actor;
  });
  const seating = createSeatFurnitureBatches(scene);
  const camera = new PerspectiveCamera(45, 1, .1, 100);
  camera.position.z = 10;
  seating.place([actors[0]]);
  seating.updateView(camera, false);
  const batches = scene.children.filter(child => child instanceof InstancedMesh);
  expect(batches).toHaveLength(2);
  expect(batches.every(batch => batch.count === 1 && !batch.visible)).toBe(true);
  expect(actors[0].opaqueFurniture.every(mesh => mesh.visible)).toBe(true);
  seating.place(actors);
  seating.updateView(camera, false);
  expect(batches.every(batch => batch.count === 2 && batch.visible)).toBe(true);
  expect(actors[0].opaqueFurniture.every(mesh => !mesh.visible)).toBe(true);
  expect(actors[0].getObjectByName('contact shadow')?.visible).toBe(true);
  seating.updateView(camera, true);
  expect(batches.every(batch => !batch.visible)).toBe(true);
  expect(actors[0].opaqueFurniture.every(mesh => mesh.visible)).toBe(true);
  camera.position.z = 1;
  seating.updateView(camera, false);
  expect(batches.every(batch => !batch.visible)).toBe(true);
  camera.position.z = 10;
  seating.updateView(camera, false);
  seating.place([actors[1]]);
  expect(actors[1].opaqueFurniture.every(mesh => mesh.visible)).toBe(true);
  expect(batches.every(batch => !batch.visible)).toBe(true);
  seating.dispose();
  expect(batches.every(batch => batch.parent === null)).toBe(true);
});

it('keeps a full chair width between stations and all the tabletop settings on the felt', () => {
  const dealer = new Vector3(0, floorHeight, dealerZ);
  for (let count = 1; count <= 32; count++) {
    const halfWidth = tableHalfWidth(count - 1);
    const stations = [dealer];
    for (let slot = 0; slot < count; slot++) {
      const chair = new Object3D();
      positionSeat(chair, slot, halfWidth);
      expect(stations.every(station => station.distanceTo(chair.position) >= .719)).toBe(true);
      stations.push(chair.position);
      const cup = chair.localToWorld(new Vector3(drinkPlace.x, 0, drinkPlace.z));
      expect(Math.abs(cup.x) + drinkPlace.radius).toBeLessThan(halfWidth - .082);
      expect(Math.abs(cup.z) + drinkPlace.radius).toBeLessThan(tableHalfDepth - .082);
      for (const side of [-1, 1]) for (const end of [-1, 1]) {
        const corner = chair.localToWorld(new Vector3(
          seatCard.x + side * cardWidth / 2, 0, seatCard.z + end * cardLength / 2,
        ));
        expect(Math.abs(corner.x)).toBeLessThan(halfWidth - .082);
        expect(Math.abs(corner.z)).toBeLessThan(tableHalfDepth - .082);
      }
    }
  }
});

it.each([[2, 2.24], [4, 2.24], [14, 5.12], [15, 5.12], [32, 12.32]])(
  'uses a %i-player layout with a %f m tabletop', (count, length) => {
    expect(tableHalfWidth(count - 1) * 2).toBeCloseTo(length);
    expect(tableHalfDepth * 2).toBeCloseTo(1.44);
  },
);

it('keeps players on the long sides in place as the next leaf opens', () => {
  for (let count = 3; count < 32; count++) for (let slot = 2; slot < count; slot++) {
    const oldSeat = new Object3D(), nextSeat = new Object3D();
    positionSeat(oldSeat, slot, tableHalfWidth(count - 1));
    positionSeat(nextSeat, slot, tableHalfWidth(count));
    expect(nextSeat.position.equals(oldSeat.position)).toBe(true);
  }
});

import { Object3D, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { roomHalfDepth } from '../environment/pokerEnvironment';
import { dealerZ, floorHeight, positionSeat, tableHalfDepth, tableHalfWidth } from '../environment/pokerFurniture';
import { createDepartureRoute } from './pokerDeparture';

it.each([2, 7, 15, 32])('walks every player at a %i-seat table around the chairs to the entry', count => {
  const width = tableHalfWidth(count - 1);
  const seats = Array.from({ length: count }, (_, slot) => {
    const seat = new Object3D();
    positionSeat(seat, slot, width);
    return seat;
  });
  const chairs = [new Vector3(0, floorHeight, dealerZ), ...seats.map(seat => seat.position)];
  for (const seat of seats) {
    const route = createDepartureRoute(seat, width, roomHalfDepth);
    const at = (ms: number) => route.sample(route.progress(ms));
    expect(at(0)).toMatchObject({ x: 0, z: 0, distance: 0, fade: 1 });
    expect(at(0).yaw).toBeCloseTo(0);
    expect(at(500).distance).toBe(0);
    const previous = seat.position.clone();
    let rail = Infinity, clearance = Infinity, alignment = 1;
    for (let ms = 60; ms < route.durationMs; ms += 60) {
      const { x, z, yaw, distance, fade } = at(ms);
      if (!distance) continue;
      const here = seat.localToWorld(new Vector3(x, 0, z));
      rail = Math.min(rail, Math.max(Math.abs(here.x) - width, Math.abs(here.z) - tableHalfDepth));
      for (const chair of chairs) {
        if (chair !== seat.position) clearance = Math.min(clearance, here.distanceTo(chair));
      }
      const heading = yaw + seat.rotation.y;
      const forward = new Vector3(Math.sin(heading), 0, Math.cos(heading));
      const stride = here.clone().sub(previous);
      expect(stride.length()).toBeLessThan(.10);
      alignment = Math.min(alignment, forward.dot(stride.normalize()));
      if (fade < 1) expect(here.z).toBeGreaterThan(roomHalfDepth - 1);
      previous.copy(here);
    }
    expect(rail).toBeGreaterThan(.15);
    expect(clearance).toBeGreaterThan(.55);
    expect(alignment).toBeGreaterThan(.95);
    expect(at(route.durationMs - 500).fade).toBe(1);
    expect(at(route.durationMs - 180).fade).toBeCloseTo(.5, 1);
    const { x, z, distance, fade } = at(route.durationMs);
    const end = seat.localToWorld(new Vector3(x, 0, z));
    expect(Math.abs(end.x)).toBeLessThan(.65);
    expect(end.z).toBeGreaterThan(roomHalfDepth - .5);
    expect(end.z).toBeLessThan(roomHalfDepth);
    expect(route.durationMs).toBeCloseTo(820 + 1000 * distance / 1.32);
    expect(fade).toBe(0);
    expect(route.progress(route.durationMs + 500)).toBe(1);
  }
});

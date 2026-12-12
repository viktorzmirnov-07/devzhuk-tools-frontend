import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import type { InstancedMesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PlaceBox } from './pokerEnvironment';
import { makeInvitation } from '../props/pokerInvitation';

export const alcoveHalfWidth = 1.71;
export const alcoveHeight = 2.26;
export const cabinetTravelMs = 2200;

export const alcoveWall = (halfDepth: number, height: number) => {
  const edges = [-1, 1].map(side => new PlaneGeometry(halfDepth - alcoveHalfWidth, height)
    .translate(side * (halfDepth + alcoveHalfWidth) / 2, 0, 0));
  const lintel = new PlaneGeometry(alcoveHalfWidth * 2, height - alcoveHeight).translate(0, alcoveHeight / 2, 0);
  const wall = mergeGeometries([...edges, lintel])!;
  for (const plane of [...edges, lintel]) plane.dispose();
  return wall;
};

type Joinery = (parent: Group, build: (box: PlaceBox) => void) => InstancedMesh;
type Bench = { group: Group; left: Mesh; right: Mesh };

export const makePokerCabinet = (wall: Group, front: Bench, back: Bench, joinery: Joinery) => {
  const pivot = new Group();
  pivot.name = 'Revolving panel';
  back.group.rotation.y = Math.PI;
  const note = makeInvitation();
  back.group.add(note);
  back.group.visible = back.left.visible = back.right.visible = false;
  pivot.add(front.group, back.group);
  const core = joinery(pivot, box => {
    box('#431f15', 0, alcoveHeight / 2, 0, 2 * alcoveHalfWidth, alcoveHeight, .085);
    for (const side of [-1, 1]) {
      box('#7a4329', 0, 2.06, side * .057, 3.20, .32, .044);
      box('#522615', 0, 2.06, side * .081, 3.13, .26, .012);
      for (const x of [-1.64, 1.64]) box('#784029', x, 1.125, side * .064, .059, 2.25, .055);
    }
  });
  const recess = new Group();
  recess.visible = false;
  const liningBoards = joinery(recess, box => {
    box('#2c1a14', 0, -.018, -1.03, 3.6, .036, 2.06);
    box('#251510', 0, alcoveHeight + .018, -1.03, 3.6, .036, 2.06);
    box('#21151a', 0, 1.13, -2.05, 3.6, 2.26, .06);
    for (const x of [-1.4, -.72, 0, .72, 1.4]) box('#39251c', x, 1.13, -1.97, .057, 2.26, .11);
    for (const sign of [-1, 1]) {
      box('#39251c', sign * 1.76, 1.13, -1.03, .08, 2.26, 2.06);
      for (const y of [.12, 1.04, 2.14]) box('#543521', sign * 1.725, y, -1.04, .035, .064, 2.08);
    }
  });
  // From above, keep the backstage geometry inside the room's cutaway silhouette.
  const roof = new Mesh(new PlaneGeometry(12, 2.1), new MeshBasicMaterial({ colorWrite: false }));
  roof.rotation.x = -Math.PI / 2;
  roof.position.set(0, alcoveHeight + .04, -1.05);
  roof.renderOrder = -1;
  recess.add(roof);
  wall.add(pivot, recess);

  let from = 0, goal = 0, started = 0, progress = 0;
  const at = (now: number) => {
    const travel = Math.max(0, (now - started) / cabinetTravelMs);
    return goal ? Math.min(1, from + travel) : Math.max(0, from - travel);
  };
  return {
    left: front.left, right: front.right, back: back.group, backLeft: back.left, backRight: back.right, note,
    get ready() { return progress === 1; },
    update(open: boolean, now: number, reducedMotion: boolean) {
      const next = open ? 1 : 0;
      if (progress === next && goal === next) return false;
      if (goal !== next || (reducedMotion && progress !== goal)) {
        from = reducedMotion ? next : at(now);
        goal = next;
        started = now;
      }
      progress = at(now);
      // Withdraw into the recess during travel so the corner clears the end chair.
      const turn = progress * progress * (3 - 2 * progress);
      pivot.position.z = -.25 * Math.sin(Math.PI * progress);
      pivot.rotation.y = Math.PI * turn;
      front.group.visible = progress < 1;
      back.group.visible = progress > 0;
      recess.visible = progress > 0 && progress < 1;
      front.left.visible = front.right.visible = progress === 0;
      back.left.visible = back.right.visible = progress === 1;
      return progress !== goal;
    },
    cutaway(distance: number, z: number, height: number) {
      const beside = Math.abs(z) < alcoveHalfWidth && height < alcoveHeight;
      const clearance = progress > 0 && progress < 1 ? 1.48 : height < .97 ? .79 : .21;
      pivot.visible = !beside || distance > clearance;
    },
    dispose() {
      core.dispose();
      liningBoards.dispose();
    },
  };
};

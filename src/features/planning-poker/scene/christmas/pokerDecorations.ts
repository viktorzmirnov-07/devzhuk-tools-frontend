import type { Camera, Object3D, Scene } from 'three';
import { releaseMeshes } from '../materials/pokerMaterials';
import { baseTableHalfWidth, feltHeight, floorHeight, type PokerFurniture } from '../environment/pokerFurniture';
import type { makePokerEnvironment } from '../environment/pokerEnvironment';
import type { RoomProp } from '../controls/pokerRoomPicking';
import { followPokerChristmas } from './pokerChristmas';
import { makeChristmasTree, makePresents } from './pokerChristmasTree';
import { makeGingerbreadHouse, makeLibraryLights, makeWallGarland, makeWindowGarland } from './pokerGarlands';
import { christmasCardBack, makeCandyJar, makeSantaHat } from './pokerChristmasTable';
import { makeFireplace } from './pokerFireplace';
import { makeChristmasRug } from './pokerChristmasRug';

type Environment = ReturnType<typeof makePokerEnvironment>;

export const setupPokerChristmas = (
  scene: Scene, furniture: PokerFurniture, lounge: Pick<Environment, 'windowPane' | 'setWinter'>,
  invalidate: () => void, onPresent: () => void,
  room?: { walls: Environment['walls']; fridge: Object3D; headSocket: Object3D },
) => {
  const gifts: RoomProp[] = [];
  let halfWidth = baseTableHalfWidth;
  let fit: ((width: number) => void) | undefined;
  let roomTree: Object3D | undefined;
  const season = followPokerChristmas(clock => {
    const props: Object3D[] = [];
    const place = (parent: Object3D, item: Object3D) => {
      props.push(item);
      parent.add(item);
    };
    const { tree, presents, light } = makeChristmasTree(clock);
    gifts.push({ mesh: presents, activate: onPresent });
    const jar = makeCandyJar(clock);
    place(scene, jar);
    if (room) {
      roomTree = tree;
      tree.position.z = .90;
      tree.rotation.y = -.34;
      place(room.walls.library, tree);
      const { hearth, glow } = makeFireplace(clock);
      place(room.walls.library, hearth);
      // The wall and tree can be cut away independently. Keep their light
      // sources in the scene, like the ceiling lamps, even when looking through them.
      scene.attach(glow);
      props.push(glow);
      const lightOffset = light.position.clone();
      place(scene, light);
      place(room.fridge, makeGingerbreadHouse(clock));
      place(room.headSocket, makeSantaHat());
      const carpet = makeChristmasRug(halfWidth);
      place(scene, carpet.rug);
      const library = makeLibraryLights(clock);
      place(room.walls.library, library.lights);
      for (const wall of ['coffee','banquette','entry'] as const)
        place(room.walls[wall], makeWallGarland(wall, clock));
      jar.position.set(.33, feltHeight, -.35);
      fit = width => {
        tree.position.x = Math.max(2.70, width + 1.34);
        tree.localToWorld(light.position.copy(lightOffset));
        library.fit(room.walls.banquette.position.x);
        carpet.fit(width);
      };
      fit(halfWidth);
    } else {
      tree.position.set(-1.25, floorHeight, -2.17);
      tree.scale.setScalar(.68);
      tree.rotation.y = .35;
      place(scene, tree);
      jar.position.set(-.025, feltHeight, -.35);
      // The table hides the foot of the tree in the two-seat lounge.
      const parcel = makePresents(true);
      parcel.position.set(-.713, feltHeight, -.293);
      place(scene, parcel);
      gifts.push({ mesh: parcel, activate: onPresent });
    }
    place(lounge.windowPane, makeWindowGarland(clock, !room));
    lounge.setWinter(clock);
    const original = furniture.cardBack.image;
    furniture.cardBack.image = christmasCardBack();
    furniture.cardBack.needsUpdate = true;
    return () => {
      gifts.length = 0;
      fit = undefined;
      roomTree = undefined;
      lounge.setWinter(null);
      furniture.cardBack.image = original;
      furniture.cardBack.needsUpdate = true;
      for (const item of props) {
        item.removeFromParent();
        releaseMeshes(item);
      }
    };
  }, invalidate);
  return {
    ...season,
    gifts,
    update(time: number, reducedMotion: boolean, camera?: Camera) {
      season.update(time, reducedMotion);
      if (roomTree && room && camera) {
        // Cut away the corner like the kitchen when orbiting behind the
        // branches. The seated camera can still look straight at the tree.
        const { x, y, z } = camera.position;
        const treeZ = room.walls.library.position.z + roomTree.position.z;
        roomTree.visible = !(x > roomTree.position.x - .91 && z < treeZ + .8 && y < floorHeight + 3.18);
      }
    },
    fit(width: number) {
      halfWidth = width;
      fit?.(width);
    },
  };
};

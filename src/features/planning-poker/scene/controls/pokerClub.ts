import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { pillowSequence, type ClubView, type Pillow } from '../../model/pokerCabinet';
import type { makePokerEnvironment } from '../environment/pokerEnvironment';

export const createPokerClub = (camera: PerspectiveCamera,
  { cabinet, fridge }: ReturnType<typeof makePokerEnvironment>,
  turnWall: (open: boolean) => void, inspect: (view: ClubView) => void) => {
  let sequence = pillowSequence();
  const view = new PerspectiveCamera(58, 1, .008, 90);
  const target = new Vector3(), normal = new Vector3();
  let opened = false;
  let unlocked = false;
  let viewingFridge = false;
  let started = 0;
  let turning = false;
  let moving = false;
  const tap = (side: Pillow) => {
    if (!turning && cabinet.ready === opened && sequence(side)) turnWall(!opened);
  };

  return {
    tap,
    props: [
      { mesh: cabinet.left, activate: () => tap('left') },
      { mesh: cabinet.right, activate: () => tap('right') },
      { mesh: cabinet.backLeft, activate: () => tap('left') },
      { mesh: cabinet.backRight, activate: () => tap('right') },
      { mesh: cabinet.note, activate: () => { if (opened && cabinet.ready) inspect('note'); } },
      { mesh: fridge.hit, activate: () => { if (unlocked) inspect('fridge'); } },
    ],
    get moving() { return moving; },
    get shadowsMoving() { return turning || fridge.isDoorMoving(); },
    sync(open: boolean, initial: boolean, now: number) {
      if (opened !== open) sequence = pillowSequence();
      opened = open;
      if (initial) cabinet.update(open, now, true);
    },
    focus(next: ClubView | null, fridgeUnlocked: boolean, now: number) {
      if (unlocked !== fridgeUnlocked) fridge.setUnlocked(fridgeUnlocked);
      unlocked = fridgeUnlocked;
      if (next === 'fridge' && !viewingFridge) started = now;
      viewingFridge = next === 'fridge' && unlocked;
    },
    update(now: number, reduced: boolean, width: number, height: number) {
      turning = cabinet.update(opened, now, reduced);
      const fridgeMoving = fridge.update(viewingFridge, now, reduced);
      moving = turning || fridgeMoving;
      if (!viewingFridge) return null;
      view.aspect = width / height;
      fridge.target.getWorldPosition(target);
      fridge.target.getWorldDirection(normal);
      // Keep the eye inside the aisle, including in portrait on a narrow phone.
      const extent = Math.max(fridge.height * 1.12, fridge.width * 1.14 / view.aspect);
      view.position.copy(target).addScaledVector(normal, 1.32);
      view.lookAt(target);
      const t = reduced ? 1 : MathUtils.smoothstep(now - started, 0, 770);
      view.position.lerp(camera.position, 1 - t);
      view.quaternion.slerp(camera.quaternion, 1 - t);
      view.fov = MathUtils.lerp(camera.fov, MathUtils.radToDeg(2 * Math.atan(extent / 2.64)), t);
      moving ||= t < 1;
      view.updateProjectionMatrix();
      return view;
    },
  };
};

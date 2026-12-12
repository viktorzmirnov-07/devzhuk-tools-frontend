import { MathUtils, Mesh, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { ArcadeGame } from '../../model/pokerArcade';
import { arcadePrintHeight, arcadePrintWidth } from '../environment/pokerEnvironment';

// Keep the table camera under its normal controls, including seat changes and
// resizes during a game. The second camera never requires a second render pass.
export const createArcadeCamera = (table: PerspectiveCamera, frames: Record<ArcadeGame, Mesh>,
  stretch: (factor: number) => void, viewport: HTMLElement) => {
  const view = new PerspectiveCamera(table.fov, table.aspect, table.near, table.far);
  const target = new Vector3();
  const towardWall = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI);
  let selected: ArcadeGame | null = null;
  let open = false, start = 0, from = 0, amount = 0;
  let previousWidth = 0, previousHeight = 0, screenWidth = 0, screenHeight = 0;

  const focus = (game: ArcadeGame | null, now: number) => {
    if (game === (open ? selected : null)) return;
    if (game) selected = game;
    open = game !== null;
    from = amount;
    start = now;
  };

  const update = (now: number, reduced: boolean, width: number, height: number) => {
    if (!selected) return table;
    const t = reduced ? 1 : MathUtils.smoothstep(now - start, 0, 480);
    amount = MathUtils.lerp(from, open ? 1 : 0, t);
    if (!open && t === 1) {
      selected = null;
      stretch(1);
      return table;
    }

    if (previousWidth !== width || previousHeight !== height) {
      previousWidth = width;
      previousHeight = height;
      screenWidth = Math.round(Math.min(width * .86, Math.max(320, height * .71), 480));
      screenHeight = Math.round(Math.min(height * .89, screenWidth * 1.65 * arcadePrintHeight / arcadePrintWidth, 600));
      viewport.style.setProperty('--arcade-width', screenWidth + 'px');
      viewport.style.setProperty('--arcade-height', screenHeight + 'px');
    }
    const ratio = screenHeight / screenWidth * arcadePrintWidth / arcadePrintHeight;
    stretch(MathUtils.lerp(1, MathUtils.clamp(ratio, .5, 1.65), amount));
    frames[selected].getWorldPosition(target);
    const distance = 1.18;
    target.z -= distance;
    const fov = MathUtils.radToDeg(2 * Math.atan(arcadePrintWidth * height / (2 * screenWidth * distance)));
    view.position.lerpVectors(table.position, target, amount);
    view.quaternion.slerpQuaternions(table.quaternion, towardWall, amount);
    view.fov = MathUtils.lerp(table.fov, fov, amount);
    view.setViewOffset(width, height, 0, (table.view?.offsetY ?? 0) * (1 - amount), width, height);
    return view;
  };
  return { focus, update, get moving() { return selected !== null && (!open || amount < 1); } };
};

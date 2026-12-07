import { Mesh, Raycaster, Vector2 } from 'three';
import type { Camera, Intersection, Object3D, Scene } from 'three';

export interface RoomProp {
  mesh: Mesh;
  title: string;
  doubleTap?: boolean;
  activate(): void;
}

export const createPropPicker = (scene: Scene, camera: Camera, props: RoomProp[]) => {
  const ray = new Raycaster();
  const pointer = new Vector2();
  const hits: Intersection[] = [];
  return (x: number, y: number) => {
    ray.setFromCamera(pointer.set(x, y), camera);
    ray.far = Infinity;
    let nearest: RoomProp | null = null;
    for (const prop of props) {
      let parent: Object3D | null = prop.mesh;
      while (parent && parent.visible) parent = parent.parent;
      if (parent) continue;
      hits.length = 0;
      ray.intersectObject(prop.mesh, false, hits);
      if (hits.length) {
        nearest = prop;
        ray.far = hits[0].distance;
      }
    }
    if (!nearest) return null;

    // Only check occlusion when the pointer actually hits an interactive prop.
    ray.far -= .0001;
    let blocked = false;
    scene.traverseVisible(object => {
      if (blocked || !(object instanceof Mesh) || object === nearest.mesh) return;
      hits.length = 0;
      ray.intersectObject(object, false, hits);
      blocked = hits.some(({ face }) => {
        const material = Array.isArray(object.material) ? object.material[face?.materialIndex ?? 0] : object.material;
        return material?.visible && material.opacity > .1;
      });
    });
    return blocked ? null : nearest;
  };
};

/** Observe gestures alongside the camera without taking over its pointer capture. */
export const bindPropPointer = (
  canvas: HTMLCanvasElement,
  pick: (clientX: number, clientY: number) => RoomProp | null,
) => {
  let press: { id: number; x: number; y: number; prop: RoomProp } | undefined;
  let firstTap: { prop: RoomProp; time: number; x: number; y: number; type: string } | undefined;
  const pointers = new Set<number>();
  let hoverFrame = 0, hoverX = 0, hoverY = 0;
  const clearHover = () => {
    cancelAnimationFrame(hoverFrame);
    hoverFrame = 0;
    canvas.style.removeProperty('cursor');
    canvas.removeAttribute('title');
  };
  const onDown = (event: PointerEvent) => {
    clearHover();
    pointers.add(event.pointerId);
    press = undefined;
    if (pointers.size !== 1 || event.button !== 0) { firstTap = undefined; return; }
    const prop = pick(event.clientX, event.clientY);
    if (prop) press = { id: event.pointerId, x: event.clientX, y: event.clientY, prop };
    if (firstTap?.prop !== prop) firstTap = undefined;
  };
  const moved = (event: PointerEvent) => {
    return press && Math.hypot(press.x - event.clientX, press.y - event.clientY) > 6;
  };
  const onMove = (event: PointerEvent) => {
    if (pointers.size) {
      if (moved(event)) { press = undefined; firstTap = undefined; }
      return;
    }
    if (event.pointerType === 'touch' || event.buttons) return;
    hoverX = event.clientX; hoverY = event.clientY;
    if (!hoverFrame) hoverFrame = requestAnimationFrame(() => {
      hoverFrame = 0;
      const prop = pick(hoverX, hoverY);
      if (prop) {
        canvas.style.cursor = 'pointer';
        canvas.title = prop.title;
      } else clearHover();
    });
  };
  const onCancel = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId)) return;
    press = undefined;
    firstTap = undefined;
  };
  const onUp = (event: PointerEvent) => {
    const tap = press;
    pointers.delete(event.pointerId);
    press = undefined;
    if (!tap || tap.id !== event.pointerId || Math.hypot(tap.x - event.clientX, tap.y - event.clientY) > 6
        || tap.prop !== pick(event.clientX, event.clientY)) { firstTap = undefined; return; }
    if (tap.prop.doubleTap) {
      const time = performance.now();
      if (!firstTap || firstTap.prop !== tap.prop || time - firstTap.time > 500 || firstTap.type !== event.pointerType
          || Math.hypot(event.clientX - firstTap.x, event.clientY - firstTap.y) > 24) {
        firstTap = { prop: tap.prop, time, x: event.clientX, y: event.clientY, type: event.pointerType };
        return;
      }
    }
    firstTap = undefined;
    tap.prop.activate();
  };
  const onOutsideUp = (event: PointerEvent) => {
    if (event.target !== canvas) onCancel(event);
  };
  const reset = () => {
    press = undefined;
    firstTap = undefined;
    pointers.clear();
    clearHover();
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  canvas.addEventListener('lostpointercapture', onCancel);
  canvas.addEventListener('pointerleave', clearHover);
  canvas.addEventListener('wheel', clearHover);
  window.addEventListener('blur', reset);
  window.addEventListener('pointerup', onOutsideUp);
  return () => {
    reset();
    canvas.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerup', onUp);
    canvas.removeEventListener('pointercancel', onCancel);
    canvas.removeEventListener('lostpointercapture', onCancel);
    canvas.removeEventListener('pointerleave', clearHover);
    canvas.removeEventListener('wheel', clearHover);
    window.removeEventListener('blur', reset);
    window.removeEventListener('pointerup', onOutsideUp);
  };
};

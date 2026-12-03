import { Mesh, Raycaster, Vector2 } from 'three';
import type { Camera, Intersection, Object3D, Scene } from 'three';

export function createLeverPicker(scene: Scene, camera: Camera, book: Mesh) {
  const ray = new Raycaster();
  const pointer = new Vector2();
  const hits: Intersection[] = [];
  return (x: number, y: number) => {
    for (let parent: Object3D | null = book; parent; parent = parent.parent)
      if (!parent.visible) return false;
    // Most rays miss the book. Only inspect furniture and players on an actual hit.
    ray.setFromCamera(pointer.set(x, y), camera);
    ray.far = Infinity;
    hits.length = 0;
    ray.intersectObject(book, false, hits);
    const hit = hits[0];
    if (!hit) return false;

    ray.far = hit.distance - .0001;
    let blocked = false;
    scene.traverseVisible(object => {
      if (blocked || !(object instanceof Mesh) || object === book) return;
      hits.length = 0;
      ray.intersectObject(object, false, hits);
      blocked = hits.some(({ face }) => {
        const material = Array.isArray(object.material) ? object.material[face?.materialIndex ?? 0] : object.material;
        return material?.visible && material.opacity > .1;
      });
    });
    return !blocked;
  };
}

/** Observe gestures alongside the camera without taking over its pointer capture. */
export function bindLeverPointer(
  canvas: HTMLCanvasElement,
  pick: (clientX: number, clientY: number) => boolean,
  activate: () => void,
) {
  let press: { id: number; x: number; y: number } | undefined;
  const pointers = new Set<number>();
  let hoverFrame = 0, hoverX = 0, hoverY = 0;
  function clearHover() {
    cancelAnimationFrame(hoverFrame);
    hoverFrame = 0;
    canvas.style.removeProperty('cursor');
    canvas.removeAttribute('title');
  }
  function onDown(event: PointerEvent) {
    clearHover();
    pointers.add(event.pointerId);
    press = undefined;
    if (pointers.size !== 1 || event.button !== 0) return;
    if (pick(event.clientX, event.clientY)) press = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }
  function moved(event: PointerEvent) {
    return press && Math.hypot(press.x - event.clientX, press.y - event.clientY) > 6;
  }
  function onMove(event: PointerEvent) {
    if (pointers.size) {
      if (moved(event)) press = undefined;
      return;
    }
    if (event.pointerType === 'touch' || event.buttons) return;
    hoverX = event.clientX; hoverY = event.clientY;
    if (!hoverFrame) hoverFrame = requestAnimationFrame(() => {
      hoverFrame = 0;
      if (pick(hoverX, hoverY)) {
        canvas.style.cursor = 'pointer';
        canvas.title = 'secret lever';
      } else clearHover();
    });
  }
  function onCancel(event: PointerEvent) {
    pointers.delete(event.pointerId);
    press = undefined;
  }
  function onUp(event: PointerEvent) {
    const tapped = press?.id === event.pointerId && !moved(event);
    onCancel(event);
    if (tapped && pick(event.clientX, event.clientY)) activate();
  }
  function onOutsideUp(event: PointerEvent) {
    if (event.target !== canvas) onCancel(event);
  }
  function reset() {
    press = undefined;
    pointers.clear();
    clearHover();
  }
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
}

import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export interface PokerCameraState {
  firstPerson: boolean;
  canZoomIn: boolean;
  canZoomOut: boolean;
}

/** Camera input is isolated from room snapshots so votes and chips cannot reframe the scene. */
export function createPokerCamera(
  camera: PerspectiveCamera,
  canvas: HTMLCanvasElement,
  viewport: HTMLElement,
  invalidate: () => void,
  onState?: (state: PokerCameraState) => void,
) {
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 1.05, 0);
  controls.enablePan = false;
  controls.enableZoom = true;
  controls.enableDamping = false;
  // Move the orbit camera in the drag direction.
  controls.rotateSpeed = -1;
  controls.minPolarAngle = 0;
  controls.maxPolarAngle = Math.PI;
  controls.minDistance = 6;
  controls.maxDistance = 40;
  controls.zoomSpeed = .8;
  controls.update();
  let firstPerson = false;
  let initialized = false;
  let width = 800, height = 650, sceneBottom = 210, sceneHeight = 428;
  let eyePosition: Vector3 | null = null;
  let fpvYaw = 0, fpvPitch = 0, fpvFov = 70;
  let stateKey = '';
  let quiet = false;
  let fittedDistance = 0;
  let savedOrbit: { position: Vector3; target: Vector3; quaternion: typeof camera.quaternion } | null = null;
  const pointers = new Map<number, { x: number; y: number }>();
  let pinchDistance = 0;
  const framePoints: Vector3[] = [];
  for (let index = 0; index < 64; index++) {
    const angle = index * Math.PI / 32;
    framePoints.push(new Vector3(Math.cos(angle) * 4.7, -.06, Math.sin(angle) * 3.25));
    for (const dx of [-.5, .5]) for (const dz of [-.5, .5]) for (const y of [0, 2.8])
      framePoints.push(new Vector3(Math.cos(angle) * 3.85 + dx, y, Math.sin(angle) * 2.66 + dz));
  }

  function maximumFirstPersonFov() {
    // Limit vertical perspective on tall phones while retaining a useful horizontal field of view.
    return Math.min(95, MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(65)) * Math.min(1, width / height))));
  }

  function publish() {
    if (quiet) return;
    const distance = camera.position.distanceTo(controls.target);
    const state = {
      firstPerson,
      canZoomIn: firstPerson ? fpvFov > 35.01 : distance > controls.minDistance + .01,
      canZoomOut: firstPerson ? fpvFov < maximumFirstPersonFov() - .01 : distance < controls.maxDistance - .01,
    };
    const key = JSON.stringify(state);
    if (key !== stateKey) { stateKey = key; onState?.(state); }
    viewport.dataset.cameraMode = firstPerson ? 'first-person' : 'orbit';
    const rounded = (values: number[]) => values.map(value => Number(value.toFixed(6)));
    viewport.dataset.cameraPose = JSON.stringify({
      position: rounded(camera.position.toArray()), quaternion: rounded(camera.quaternion.toArray()),
      fov: Number(camera.fov.toFixed(6)), target: rounded(controls.target.toArray()),
    });
    invalidate();
  }

  function projection() {
    camera.aspect = width / height;
    if (firstPerson) {
      fpvFov = MathUtils.clamp(fpvFov, 35, maximumFirstPersonFov());
      camera.fov = Math.min(130, MathUtils.radToDeg(2 * Math.atan(
        Math.tan(MathUtils.degToRad(fpvFov / 2)) * Math.max(1, height / width),
      )));
    } else camera.fov = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(18)) * height / sceneHeight));
    camera.setViewOffset(width, height, 0, (sceneBottom - 12) / 2, width, height);
    camera.updateProjectionMatrix();
  }

  function framingDistance(direction: Vector3, target = controls.target) {
    const framingCamera = camera.clone();
    framingCamera.position.copy(target).add(direction);
    framingCamera.lookAt(target);
    const inverse = framingCamera.quaternion.clone().invert();
    const halfHeight = Math.tan(MathUtils.degToRad(18)) * .93;
    const halfWidth = halfHeight * width / sceneHeight;
    let distance = 0;
    for (const point of framePoints) {
      const projected = point.clone().sub(target).applyQuaternion(inverse);
      distance = Math.max(distance, projected.z + Math.abs(projected.x) / halfWidth,
        projected.z + Math.abs(projected.y) / halfHeight);
    }
    return distance;
  }

  function fit(direction: Vector3) {
    const distance = framingDistance(direction);
    controls.maxDistance = Math.max(24, distance * 2);
    camera.position.copy(controls.target).addScaledVector(direction, distance);
    fittedDistance = distance;
    controls.update();
  }

  function applyLook() {
    camera.lookAt(camera.position.clone().add(new Vector3(
      Math.sin(fpvYaw) * Math.cos(fpvPitch), Math.sin(fpvPitch), Math.cos(fpvYaw) * Math.cos(fpvPitch),
    )));
    publish();
  }

  function resetFirstPerson() {
    if (!eyePosition) return;
    camera.position.copy(eyePosition);
    const towardTable = new Vector3(0, 1.48, 0).sub(camera.position);
    fpvYaw = Math.atan2(towardTable.x, towardTable.z);
    fpvPitch = Math.atan2(towardTable.y, Math.hypot(towardTable.x, towardTable.z));
    fpvFov = width < height ? 85 : 70;
    projection();
    applyLook();
  }

  function clearPointers() {
    for (const id of pointers.keys()) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    pointers.clear();
    pinchDistance = 0;
  }

  function zoomBy(factor: number) {
    if (!Number.isFinite(factor) || factor <= 0) return;
    if (firstPerson) {
      fpvFov = MathUtils.clamp(fpvFov * factor, 35, maximumFirstPersonFov());
      projection();
      publish();
    } else {
      controls.dollyIn(factor);
      publish();
    }
  }

  function onPointerDown(event: PointerEvent) {
    if (!firstPerson || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.preventDefault();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDistance = Math.hypot(a.x - b.x, a.y - b.y);
    }
  }

  function onPointerMove(event: PointerEvent) {
    const previous = pointers.get(event.pointerId);
    if (!firstPerson || !previous) return;
    event.preventDefault();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDistance > 0 && distance > 0) zoomBy(pinchDistance / distance);
      pinchDistance = distance;
    } else {
      fpvYaw += (event.clientX - previous.x) * .005;
      fpvPitch = MathUtils.clamp(fpvPitch + (event.clientY - previous.y) * .004, -1.1, .75);
      applyLook();
    }
  }

  function onPointerUp(event: PointerEvent) {
    pointers.delete(event.pointerId);
    pinchDistance = 0;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  }

  function onWheel(event: WheelEvent) {
    if (!firstPerson) return;
    event.preventDefault();
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1);
    zoomBy(Math.exp(MathUtils.clamp(delta, -1000, 1000) * .001));
  }

  controls.addEventListener('change', publish);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('lostpointercapture', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  return {
    get firstPerson() { return firstPerson; },
    resize(w: number, h: number, bottom = 210, top = 12) {
      if (initialized && width === w && height === h && sceneBottom === bottom && sceneHeight === Math.max(1, h - bottom - top)) return;
      const orbitPosition = firstPerson && savedOrbit ? savedOrbit.position : camera.position;
      const orbitTarget = firstPerson && savedOrbit ? savedOrbit.target : controls.target;
      const oldOffset = orbitPosition.clone().sub(orbitTarget);
      const zoomRatio = initialized ? oldOffset.length() / framingDistance(oldOffset.clone().normalize(), orbitTarget) : 1;
      width = w; height = h; sceneBottom = bottom; sceneHeight = Math.max(1, height - bottom - top);
      quiet = true;
      if (!initialized) {
        fit((width < 540 ? new Vector3(10.6, 7, 2) : new Vector3(1.6, 7, 10.6)).normalize());
        initialized = true;
      } else if (!firstPerson) {
        const offset = camera.position.clone().sub(controls.target);
        const direction = offset.normalize();
        fit(direction);
        camera.position.copy(controls.target).addScaledVector(direction,
          MathUtils.clamp(fittedDistance * zoomRatio, controls.minDistance, controls.maxDistance));
        controls.update();
      } else if (savedOrbit) {
        const offset = savedOrbit.position.clone().sub(savedOrbit.target);
        const direction = offset.normalize();
        fittedDistance = framingDistance(direction, savedOrbit.target);
        controls.maxDistance = Math.max(24, fittedDistance * 2);
        savedOrbit.position.copy(savedOrbit.target).addScaledVector(direction,
          MathUtils.clamp(fittedDistance * zoomRatio, controls.minDistance, controls.maxDistance));
      }
      projection();
      quiet = false;
      publish();
    },
    setSeat(eye: Vector3 | null) {
      const firstSeat = eyePosition === null;
      eyePosition = eye?.clone() ?? null;
      if (firstSeat && firstPerson && eyePosition) resetFirstPerson();
    },
    setFirstPerson(value: boolean) {
      if (value === firstPerson || (value && !eyePosition)) return;
      clearPointers();
      if (value) {
        savedOrbit = { position: camera.position.clone(), target: controls.target.clone(), quaternion: camera.quaternion.clone() };
        firstPerson = true;
        controls.enabled = false;
        resetFirstPerson();
      } else {
        firstPerson = false;
        controls.enabled = true;
        quiet = true;
        if (savedOrbit) {
          camera.position.copy(savedOrbit.position);
          controls.target.copy(savedOrbit.target);
          controls.update();
          camera.position.copy(savedOrbit.position);
          camera.quaternion.copy(savedOrbit.quaternion);
        }
        projection();
        quiet = false;
        publish();
      }
    },
    zoomBy,
    resetView() {
      clearPointers();
      if (firstPerson) resetFirstPerson();
      else {
        quiet = true;
        controls.target.set(0, 1.05, 0);
        fit((width < 540 ? new Vector3(10.6, 7, 2) : new Vector3(1.6, 7, 10.6)).normalize());
        projection();
        quiet = false;
        publish();
      }
    },
    dispose() {
      clearPointers();
      controls.removeEventListener('change', publish);
      controls.dispose();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('lostpointercapture', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      delete viewport.dataset.cameraMode;
      delete viewport.dataset.cameraPose;
    },
  };
}

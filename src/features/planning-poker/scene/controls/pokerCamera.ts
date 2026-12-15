import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { baseTableHalfWidth, dealerZ, feltHeight, floorHeight, tableHalfDepth } from '../environment/pokerFurniture';
import { scoreboardTop, scoreboardWidth, scoreboardZ } from '../props/pokerScoreboard';

export interface PokerCameraState {
  firstPerson: boolean;
  viewingSet: boolean;
  canZoomIn: boolean;
  canZoomOut: boolean;
}

// Centre the opening shot between the felt and the four hanging screens.
export const tableViewHeight = 1.26;

interface CameraShot {
  target: Vector3;
  eye: Vector3;
  rotated: boolean;
  distance: number;
  yaw: number;
  pitch: number;
  fov: number;
}

/** Camera input is isolated from room snapshots so votes and chips cannot reframe the scene. */
export const createPokerCamera = (
  camera: PerspectiveCamera,
  canvas: HTMLCanvasElement,
  viewport: HTMLElement,
  invalidate: () => void,
  onState?: (state: PokerCameraState) => void,
  frameTree?: () => boolean,
) => {
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, tableViewHeight, 0);
  controls.enablePan = false;
  controls.enableZoom = true;
  controls.enableDamping = false;
  // Apply each drag axis separately below. OrbitControls still handles zoom and its limits.
  controls.enableRotate = false;
  controls.minPolarAngle = 0;
  controls.maxPolarAngle = MathUtils.degToRad(85);
  controls.minDistance = 2.25;
  controls.maxDistance = 40;
  controls.zoomSpeed = .8;
  controls.update();
  let firstPerson = false;
  let orbitRotated = false;
  let initialized = false;
  let width = 800, height = 650, sceneBottom = 210, sceneHeight = 428;
  let eyePosition: Vector3 | null = null;
  let oppositeEye: Vector3 | null = null;
  let fpvYaw = 0, fpvPitch = 0, fpvFov = 70;
  let stateKey = '';
  let quiet = false;
  let fittedDistance = 0;
  let tableView: CameraShot | null = null;
  let transition: { from: CameraShot; to: CameraShot; start: number } | null = null;
  let savedOrbit: { position: Vector3; target: Vector3; quaternion: typeof camera.quaternion } | null = null;
  const pointers = new Map<number, { x: number; y: number }>();
  let pinchDistance = 0;
  let tableWidth = baseTableHalfWidth;
  let endSeatsOnly = true;
  const occupiedBounds = (halfWidth: number, onlyEnds: boolean) => {
    const points = [
      new Vector3(0, floorHeight + 1.37, dealerZ + .25),
      new Vector3(0, floorHeight, dealerZ - .25),
    ];
    for (const side of [-1, 1]) for (const end of [-1, 1]) {
      points.push(new Vector3(side * scoreboardWidth / 2, scoreboardTop + .025, scoreboardZ + end * scoreboardWidth / 2));
      points.push(new Vector3(end * halfWidth, feltHeight, side * tableHalfDepth));
      for (const y of [floorHeight, 1.55]) {
        points.push(new Vector3(end * (halfWidth + .46), y, side * .27));
        if (!onlyEnds) points.push(new Vector3(end * (halfWidth - .15), y, side * (tableHalfDepth + .47)));
      }
    }
    return points;
  };
  let framePoints = occupiedBounds(tableWidth, endSeatsOnly);

  const maximumFirstPersonFov = () => {
    // Limit vertical perspective on tall phones while retaining a useful horizontal field of view.
    return Math.min(95, MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(65)) * Math.min(1, width / height))));
  };

  const publish = () => {
    if (quiet) return;
    const distance = camera.position.distanceTo(controls.target);
    const state = {
      firstPerson,
      viewingSet: !!tableView,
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
  };

  const projection = () => {
    camera.aspect = width / height;
    if (firstPerson) {
      fpvFov = MathUtils.clamp(fpvFov, 35, maximumFirstPersonFov());
      camera.fov = Math.min(130, MathUtils.radToDeg(2 * Math.atan(
        Math.tan(MathUtils.degToRad(fpvFov / 2)) * Math.max(1, height / width),
      )));
    } else camera.fov = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(18)) * height / sceneHeight));
    camera.setViewOffset(width, height, 0, (sceneBottom - 12) / 2, width, height);
    camera.updateProjectionMatrix();
  };

  const framingDistance = (direction: Vector3, target = controls.target) => {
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
  };

  const fit = (direction: Vector3) => {
    const distance = framingDistance(direction);
    controls.maxDistance = Math.max(24, distance * 2);
    camera.position.copy(controls.target).addScaledVector(direction, distance);
    fittedDistance = distance;
    controls.update();
  };

  const openingDirection = () => {
    const extended = MathUtils.smoothstep(tableWidth, baseTableHalfWidth, 2.56);
    const portrait = 1 - MathUtils.smoothstep(width / sceneHeight, .82, 1.16);
    // View a long table more nearly end-on in portrait, using the height of the phone.
    const direction = new Vector3(1.2 + .85 * extended, 4.5 + 1.3 * extended, 10)
      .lerp(new Vector3(2.1 + 7.9 * extended, 4.5 + 9.5 * extended, 10 - 6.2 * extended), portrait);
    // On narrow screens approach from the other end so the tree fits
    // behind the table without shrinking the seats or changing zoom.
    if (frameTree?.()) {
      const wide = direction.x - 2.35 * MathUtils.smoothstep(tableWidth, 2.56, 6.16);
      direction.x = MathUtils.lerp(-5.7 - 4.3 * extended, wide, MathUtils.smoothstep(width / sceneHeight, .83, 1.72));
    }
    return direction.normalize();
  };

  const applyLook = () => {
    camera.lookAt(camera.position.clone().add(new Vector3(
      Math.sin(fpvYaw) * Math.cos(fpvPitch), Math.sin(fpvPitch), Math.cos(fpvYaw) * Math.cos(fpvPitch),
    )));
    publish();
  };

  const captureShot = (): CameraShot => {
    const offset = camera.position.clone().sub(controls.target);
    return {
      target: controls.target.clone(), eye: camera.position.clone(), rotated: orbitRotated,
      distance: offset.length(), fov: fpvFov,
      yaw: firstPerson ? fpvYaw : Math.atan2(offset.x, offset.z),
      pitch: firstPerson ? fpvPitch : Math.atan2(offset.y, Math.hypot(offset.x, offset.z)),
    };
  };

  const filmSetShot = (): CameraShot => {
    const target = new Vector3(0, 1.22, 4.35);
    // An aisle viewpoint clears the row of seated players at a full table.
    const eye = new Vector3(.10, 1.53, 1.55);
    const ray = target.clone().sub(eye);
    // Frame the 4.24 m opening above the tray, including on tall phones.
    const distance = Math.max(4.4, 2.25 * sceneHeight / (width * Math.tan(Math.PI / 10)));
    return {
      target, eye, distance, rotated: true, fov: width < height ? 78 : 54,
      yaw: firstPerson ? Math.atan2(ray.x, ray.z) : Math.PI - .08,
      pitch: firstPerson ? Math.atan2(ray.y, Math.hypot(ray.x, ray.z)) : .14,
    };
  };

  const advanceCamera = (now: number, immediate: boolean) => {
    if (!transition) return false;
    const { from, to, start } = transition;
    const t = immediate ? 1 : MathUtils.smoothstep(now - start, 0, 680);
    const turn = Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw));
    const yaw = from.yaw + turn * t, pitch = MathUtils.lerp(from.pitch, to.pitch, t);
    if (firstPerson) {
      camera.position.lerpVectors(from.eye, to.eye, t);
      fpvYaw = yaw;
      fpvPitch = pitch;
      fpvFov = MathUtils.lerp(from.fov, to.fov, t);
      projection();
      applyLook();
    } else {
      const distance = MathUtils.lerp(from.distance, to.distance, t);
      controls.target.lerpVectors(from.target, to.target, t);
      camera.position.setFromSphericalCoords(distance, Math.PI / 2 - pitch, yaw).add(controls.target);
      controls.update();
    }
    if (t === 1) {
      transition = null;
      // OrbitControls may suppress its change event for the last fraction of a pixel.
      publish();
    }
    return t < 1;
  };

  const viewSet = (value: boolean, now: number, immediate: boolean) => {
    if (value === !!tableView) return;
    const from = captureShot();
    const to = value ? filmSetShot() : tableView!;
    tableView = value ? transition?.to ?? from : null;
    transition = { from, to, start: now };
    orbitRotated = to.rotated;
    clearPointers();
    advanceCamera(now, immediate);
    publish();
  };

  const resetFirstPerson = () => {
    if (!eyePosition) return;
    camera.position.copy(eyePosition);
    // Look across the table at eye level, with room for the felt below.
    const dx = (oppositeEye?.x ?? 0) - eyePosition.x, dz = (oppositeEye?.z ?? 0) - eyePosition.z;
    fpvYaw = Math.atan2(dx, dz);
    const elevation = Math.atan2((oppositeEye?.y ?? eyePosition.y) - eyePosition.y, Math.hypot(dx, dz));
    fpvPitch = MathUtils.clamp(elevation, -.2, .2) + MathUtils.degToRad(4);
    fpvFov = width < height ? 85 : 76;
    projection();
    applyLook();
  };

  const clearPointers = () => {
    for (const id of pointers.keys()) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    pointers.clear();
    pinchDistance = 0;
  };

  const zoomBy = (factor: number) => {
    if (!Number.isFinite(factor) || factor <= 0) return;
    transition = null;
    if (firstPerson) {
      fpvFov = MathUtils.clamp(fpvFov * factor, 35, maximumFirstPersonFov());
      projection();
      publish();
    } else {
      controls.dollyIn(factor);
      publish();
    }
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') {
      const panModifier = event.ctrlKey || event.metaKey || event.shiftKey;
      const rotateButton = !firstPerson && panModifier ? 2 : 0;
      if (event.button !== rotateButton) return;
    }
    event.preventDefault();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (firstPerson) canvas.setPointerCapture(event.pointerId);
    if (firstPerson && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDistance = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };

  const onPointerMove = (event: PointerEvent) => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    transition = null;
    event.preventDefault();
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size >= 2) {
      if (!firstPerson) return; // OrbitControls owns the two-finger dolly.
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDistance > 0 && distance > 0) zoomBy(pinchDistance / distance);
      pinchDistance = distance;
    } else if (firstPerson) {
      fpvYaw += (event.clientX - previous.x) * .005;
      // Seats beside the dealer look almost straight up at the overhead screen.
      fpvPitch = MathUtils.clamp(fpvPitch + (event.clientY - previous.y) * .004, -1.1, 1.45);
      applyLook();
    } else {
      const radiansPerPixel = Math.PI * 2 / canvas.clientHeight;
      const dx = event.clientX - previous.x, dy = event.clientY - previous.y;
      if (dx || dy) orbitRotated = true;
      if (dx) controls.rotateLeft(-dx * radiansPerPixel);
      if (dy) controls.rotateUp(-dy * radiansPerPixel);
    }
  };

  const onPointerUp = (event: PointerEvent) => {
    pointers.delete(event.pointerId);
    pinchDistance = 0;
    if (firstPerson && canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  };

  const onWheel = (event: WheelEvent) => {
    transition = null;
    if (!firstPerson) return;
    event.preventDefault();
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1);
    zoomBy(Math.exp(MathUtils.clamp(delta, -1000, 1000) * .001));
  };

  controls.addEventListener('change', publish);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('lostpointercapture', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });

  return {
    get firstPerson() { return firstPerson; },
    advanceCamera, viewSet,
    resize(w: number, h: number, bottom = 210, top = 12, halfWidth = tableWidth, onlyEnds = endSeatsOnly) {
      if (initialized && width === w && height === h && sceneBottom === bottom && tableWidth === halfWidth
        && endSeatsOnly === onlyEnds && sceneHeight === Math.max(1, h - bottom - top)) return;
      const orbitPosition = firstPerson && savedOrbit ? savedOrbit.position : camera.position;
      const orbitTarget = firstPerson && savedOrbit ? savedOrbit.target : controls.target;
      const oldOffset = orbitPosition.clone().sub(orbitTarget);
      const zoomRatio = initialized ? oldOffset.length() / framingDistance(oldOffset.clone().normalize(), orbitTarget) : 1;
      tableWidth = halfWidth;
      endSeatsOnly = onlyEnds;
      framePoints = occupiedBounds(halfWidth, onlyEnds);
      width = w; height = h; sceneBottom = bottom; sceneHeight = Math.max(1, height - bottom - top);
      quiet = true;
      if (tableView) {
        transition = { from: captureShot(), to: filmSetShot(), start: 0 };
        advanceCamera(0, true);
      } else if (!initialized) {
        fit(openingDirection());
        initialized = true;
      } else if (!firstPerson) {
        const direction = orbitRotated ? camera.position.clone().sub(controls.target).normalize() : openingDirection();
        fit(direction);
        camera.position.copy(controls.target).addScaledVector(direction,
          MathUtils.clamp(fittedDistance * zoomRatio, controls.minDistance, controls.maxDistance));
        controls.update();
      } else if (savedOrbit) {
        const direction = orbitRotated ? savedOrbit.position.clone().sub(savedOrbit.target).normalize() : openingDirection();
        fittedDistance = framingDistance(direction, savedOrbit.target);
        controls.maxDistance = Math.max(24, fittedDistance * 2);
        savedOrbit.position.copy(savedOrbit.target).addScaledVector(direction,
          MathUtils.clamp(fittedDistance * zoomRatio, controls.minDistance, controls.maxDistance));
        const restored = camera.clone();
        restored.position.copy(savedOrbit.position);
        restored.lookAt(savedOrbit.target);
        savedOrbit.quaternion.copy(restored.quaternion);
      }
      projection();
      quiet = false;
      publish();
    },
    setSeat(eye: Vector3 | null, peerEye: Vector3 | null = null) {
      const firstSeat = eyePosition === null;
      // Keep a first-person viewer in their chair when another table bay opens.
      const moved = firstPerson && eyePosition && eye && eye.distanceToSquared(eyePosition) > .09;
      eyePosition = eye?.clone() ?? null;
      oppositeEye = peerEye;
      if (firstSeat && firstPerson && eyePosition) resetFirstPerson();
      else if (moved && eyePosition) {
        if (tableView) tableView.eye.copy(eyePosition);
        else { camera.position.copy(eyePosition); applyLook(); }
      }
    },
    setFirstPerson(value: boolean) {
      if (value === firstPerson || (value && !eyePosition)) return;
      if (tableView) viewSet(false, 0, true);
      transition = null;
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
      transition = null;
      tableView = null;
      clearPointers();
      if (firstPerson) resetFirstPerson();
      else {
        quiet = true;
        controls.target.set(0, tableViewHeight, 0);
        orbitRotated = false;
        fit(openingDirection());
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
};

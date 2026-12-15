import {
  ACESFilmicToneMapping, Color, HemisphereLight, MathUtils, Mesh, MeshStandardMaterial, PCFShadowMap,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Scene, SpotLight, Vector3, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  defaultPreviewAppearance, guestPreviewAppearance, loadPreviewAvatarModels,
  releasePreviewAvatarModels, type PreviewAppearance,
} from './avatars/pokerPreviewAvatar';
import { buildPokerLounge } from './environment/pokerPreviewLounge';
import { PokerAvatar } from './avatars/pokerAvatar';
import { deskHeight, floorHeight, makePokerFurniture, seatCard, tableHalfDepth } from './environment/pokerFurniture';
import { cardLength, cardWidth } from './props/pokerPlayingPieces';
import { releaseMeshes } from './materials/pokerMaterials';
import { pokerAvatarFlameDurationMs } from '../model/pokerAvatarFlames';
import { createPokerAvatarFlames } from './effects/pokerAvatarFlames';
import { setupPokerChristmas } from './christmas/pokerDecorations';
import { bindPropPointer, createPropPicker } from './controls/pokerRoomPicking';
import { followPokerDaylight, skyTint } from './controls/pokerDaylight';

type Seat = 0 | 1;
const sipDuration = 1800;

export const createPokerPreviewScene = async (viewport: HTMLElement, onUnavailable?: () => void, onPresent = () => {}) => {
  await loadPreviewAvatarModels();
  // Other mounts awaiting the same asset promise can finish acquiring their rigs
  // before the loader releases any unused shared geometry.
  const releaseModels = () => { window.setTimeout(releasePreviewAvatarModels, 0); };
  let renderer: WebGLRenderer;
  try {
    if (!viewport.isConnected) throw new Error('The preview was closed.');
    renderer = new WebGLRenderer({ alpha: false, antialias: true, powerPreference: 'default' });
  } catch (error) {
    releaseModels();
    throw error;
  }
  const canvas = renderer.domElement;
  canvas.className = 'poker-preview-canvas';
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'group');
  canvas.setAttribute('aria-label', 'Lounge camera. Use the arrow keys to look around and Home to reset the view.');
  canvas.style.cssText = 'display:block;width:100%;height:100%;cursor:grab;touch-action:pan-y';
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  const scene = new Scene();
  scene.background = new Color('#1c2537');
  const camera = new PerspectiveCamera(32, 1, .08, 36);
  const focus = new Vector3(0, 1.00, -tableHalfDepth);
  let yaw = 0, elevation = .18, distance = 3.45;
  let frame = 0, disposed = false;
  let idleTimer = 0;
  let drawable = true;
  let qualityLevel = 0, consecutiveSlowFrames = 0, lastMovingFrame: number | null = null;
  let flameFrameAt = 0, flameEndsAt = 0;
  let pointer: { id: number; x: number; y: number } | null = null;
  const sips: [number | null, number | null] = [null, null];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const cleanup: Array<() => void> = [releaseModels, () => {
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    canvas.remove();
  }];

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    window.clearTimeout(idleTimer);
    for (const release of cleanup.reverse()) release();
  };

  try {
    const studio = new RoomEnvironment();
    const pmrem = new PMREMGenerator(renderer);
    let reflection;
    try {
      reflection = pmrem.fromScene(studio, .05, .1, 100, { size: 32 });
    } finally {
      studio.dispose();
      pmrem.dispose();
    }
    scene.environment = reflection.texture;
    scene.environmentIntensity = .12;
    cleanup.push(() => reflection.dispose());
    const fill = new HemisphereLight('#afc5ed', '#ae8275', .75);
    scene.add(fill);
    // A broad pendant pool falls off before the shelves, leaving the players in focus.
    const key = new SpotLight('#ffcf95', 25, 4.5, .54, .82);
    key.position.set(-.86, 2.70, .87);
    key.target.position.set(.03, .91, -.51);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    key.shadow.radius = 2;
    key.shadow.bias = -.0003;
    key.shadow.normalBias = .013;
    key.shadow.intensity = .78;
    scene.add(key, key.target);
    cleanup.push(() => key.shadow.dispose());
    const windowLight = new PointLight('#83baff', 32, 6);
    // Place the diffuse fill just inside the glazing, clear of the plaster.
    windowLight.position.set(1.7, 2.55, -3.01);
    scene.add(windowLight);
    cleanup.push(() => releaseMeshes(scene));
    const invalidate = () => {
      if (!frame && !disposed && drawable && !document.hidden) frame = requestAnimationFrame(time => draw(time));
    };

    const furniture = makePokerFurniture(scene, invalidate);
    const lounge = buildPokerLounge(scene, invalidate, 'twoSeats');
    cleanup.push(lounge.dispose);
    const christmas = setupPokerChristmas(scene, furniture, lounge, () => {
      renderer.shadowMap.needsUpdate = true;
      invalidate();
    }, onPresent);
    cleanup.push(christmas.dispose);
    const pickGift = createPropPicker(scene, camera, christmas.gifts);
    cleanup.push(bindPropPointer(canvas, (x, y) => {
      if (!christmas.isActive()) return null;
      const rect = canvas.getBoundingClientRect();
      return pickGift((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
    }));
    cleanup.push(followPokerDaylight(sky => {
      lounge.setDaylight(sky.daylight, sky.dusk, sky.azimuth);
      windowLight.color.copy(skyTint(0x83baff, 0xffefcf, 0xffad6e, sky));
      windowLight.intensity = 14 + 10 * sky.daylight;
      fill.intensity = .72 + .35 * sky.daylight;
      key.intensity = 25 - 4 * sky.daylight;
      invalidate();
    }));
    const cardPaper = new PlaneGeometry(cardWidth, cardLength).rotateX(-Math.PI / 2);
    const cardPrint = new MeshStandardMaterial({ map: furniture.cardBack, roughness: .85 });
    const avatars = [defaultPreviewAppearance, guestPreviewAppearance].map((appearance, index) => {
      const avatar = new PokerAvatar(scene, furniture);
      const side = index === 0 ? -1 : 1;
      avatar.position.set(side * .42, floorHeight, -tableHalfDepth - .18);
      avatar.rotation.y = -side * .12;
      avatar.dress(appearance);
      const card = new Mesh(cardPaper, cardPrint);
      card.position.set(seatCard.x, deskHeight + .001, seatCard.z);
      card.rotation.y = side * .14;
      avatar.add(card);
      cleanup.push(() => avatar.vacate());
      return avatar;
    });
    const avatarFlames = createPokerAvatarFlames();
    avatars[0].add(avatarFlames.group);
    cleanup.push(() => {
      avatarFlames.dispose();
      delete viewport.dataset.flamingPlayer;
    });
    viewport.append(canvas);

    const look = () => {
      camera.position.set(
        focus.x + Math.sin(yaw) * Math.cos(elevation) * distance,
        focus.y + Math.sin(elevation) * distance,
        focus.z + Math.cos(yaw) * Math.cos(elevation) * distance,
      );
      camera.lookAt(focus);
      invalidate();
    };
    const resetTiming = () => {
      consecutiveSlowFrames = 0;
      lastMovingFrame = null;
    };
    const setRenderSize = () => {
      const width = viewport.clientWidth, height = viewport.clientHeight;
      if (!width || !height) return;
      const baseRatio = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(850000 / (width * height)));
      const minimumRatio = Math.min(baseRatio, Math.max(.45, 172 / Math.min(width, height)));
      const ratio = Math.max(minimumRatio, baseRatio * [1, .72, .5][qualityLevel]);
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
    };
    const resize = () => {
      const width = viewport.clientWidth, height = viewport.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      distance = Math.max(1.32, 1.67 / camera.aspect) / (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)));
      camera.updateProjectionMatrix();
      resetTiming();
      setRenderSize();
      look();
    };
    const draw = (time: number) => {
      frame = 0;
      if (disposed || !drawable || document.hidden) return;
      const flamesVisible = avatarFlames.group.visible
        && avatarFlames.update(Math.max(0, time - flameFrameAt) / 1000, !reduceMotion.matches);
      flameFrameAt = time;
      if (!flamesVisible) delete viewport.dataset.flamingPlayer;
      const moving = sips.some(start => start !== null) || flamesVisible;
      if (moving && !reduceMotion.matches) {
        // Only consecutive frames in continuous, visible movement are evidence
        // of GPU pressure. An idle room can go minutes between draws.
        if (lastMovingFrame !== null) {
          consecutiveSlowFrames = time - lastMovingFrame > 44 ? consecutiveSlowFrames + 1 : 0;
          if (consecutiveSlowFrames >= 2 && qualityLevel < 2) {
            qualityLevel++;
            consecutiveSlowFrames = 0;
            setRenderSize();
          }
        }
        lastMovingFrame = time;
      }
      for (const seat of [0, 1] as const) {
        avatars[seat].setIdle(reduceMotion.matches ? null : time, seat + 1);
        const started = sips[seat];
        if (started === null) continue;
        const progress = reduceMotion.matches ? 1 : Math.min(1, Math.max(0, (time - started) / sipDuration));
        avatars[seat].setSip(progress);
        // On slower devices, retain the last shadows throughout a sip and
        // refresh at rest. Camera drags can always reuse the existing map.
        if (qualityLevel === 0 || progress === 1) renderer.shadowMap.needsUpdate = true;
        if (progress === 1) sips[seat] = null;
      }
      lounge.updateExterior(camera);
      christmas.update(time, reduceMotion.matches);
      renderer.render(scene, camera);
      if (sips[0] !== null || sips[1] !== null || (flamesVisible && !reduceMotion.matches)) invalidate();
      else {
        resetTiming();
        if (!idleTimer && (flamesVisible || !reduceMotion.matches)) {
          const delay = reduceMotion.matches ? Math.max(1, flameEndsAt - time) : 64;
          idleTimer = window.setTimeout(() => { idleTimer = 0; invalidate(); }, delay);
        }
      }
    };
    const beginDrag = (event: PointerEvent) => {
      if (pointer || !event.isPrimary || event.button !== 0) return;
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = 'grabbing';
    };
    const drag = (event: PointerEvent) => {
      if (pointer?.id !== event.pointerId) return;
      yaw = MathUtils.clamp(yaw - (event.clientX - pointer.x) * .0035, -.35, .35);
      // Upward drag raises the eye. Horizontal motion is independent.
      elevation = MathUtils.clamp(elevation - (event.clientY - pointer.y) * .0024, .07, .32);
      pointer.x = event.clientX; pointer.y = event.clientY;
      look();
    };
    const endDrag = () => { pointer = null; canvas.style.cursor = 'grab'; };
    const keyLook = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      switch (event.key) {
        case 'ArrowLeft': yaw = MathUtils.clamp(yaw - .05, -.35, .35); break;
        case 'ArrowRight': yaw = MathUtils.clamp(yaw + .05, -.35, .35); break;
        case 'ArrowUp': elevation = Math.min(.32, elevation + .03); break;
        case 'ArrowDown': elevation = Math.max(.07, elevation - .03); break;
        case 'Home': yaw = 0; elevation = .18; break;
        default: return;
      }
      event.preventDefault();
      look();
    };
    const handleLoss = (event: Event) => {
      event.preventDefault();
      dispose();
      onUnavailable?.();
    };
    const handleVisibility = () => {
      resetTiming();
      invalidate();
    };
    canvas.addEventListener('pointerdown', beginDrag);
    canvas.addEventListener('pointermove', drag);
    canvas.addEventListener('lostpointercapture', endDrag);
    canvas.addEventListener('keydown', keyLook);
    canvas.addEventListener('webglcontextlost', handleLoss);
    document.addEventListener('visibilitychange', handleVisibility);
    reduceMotion.addEventListener('change', invalidate);
    cleanup.push(() => {
      canvas.removeEventListener('pointerdown', beginDrag);
      canvas.removeEventListener('pointermove', drag);
      canvas.removeEventListener('lostpointercapture', endDrag);
      canvas.removeEventListener('keydown', keyLook);
      canvas.removeEventListener('webglcontextlost', handleLoss);
      document.removeEventListener('visibilitychange', handleVisibility);
      reduceMotion.removeEventListener('change', invalidate);
    });
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(viewport);
    cleanup.push(() => resizeObserver.disconnect());
    if (typeof IntersectionObserver !== 'undefined') {
      const visibility = new IntersectionObserver(([entry]) => {
        drawable = entry.isIntersecting;
        resetTiming();
        if (drawable) invalidate();
      });
      visibility.observe(viewport);
      cleanup.push(() => visibility.disconnect());
    }
    resize();
    return {
      setAppearance(seat: Seat, appearance: PreviewAppearance) {
        if (disposed) return;
        avatars[seat].dress(appearance);
        const started = sips[seat];
        if (started !== null) avatars[seat].setSip(MathUtils.clamp((performance.now() - started) / sipDuration, 0, 1));
        renderer.shadowMap.needsUpdate = true;
        invalidate();
      },
      sip(seat: Seat) {
        if (disposed || reduceMotion.matches) return;
        sips[seat] = performance.now();
        invalidate();
      },
      showAvatarFlames() {
        if (disposed || avatarFlames.group.visible) return;
        flameFrameAt = performance.now();
        flameEndsAt = flameFrameAt + pokerAvatarFlameDurationMs;
        avatarFlames.start();
        viewport.dataset.flamingPlayer = 'self';
        invalidate();
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
};

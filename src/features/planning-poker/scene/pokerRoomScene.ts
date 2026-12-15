import {
  CanvasTexture, Color, DirectionalLight, Fog,
  HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene,
  ACESFilmicToneMapping, PCFShadowMap, PMREMGenerator,
  SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { BufferGeometry, Material, Object3D } from 'three';
import type { RoomState } from '../api/pokerApi';
import { getDealerResults } from '../model/pokerRoundResults';
import type { WorldCommand } from '../model/worldCommand';
import { arcadeGames, wallMatch, type ArcadeGame } from '../model/pokerArcade';
import { createArcadeCamera } from './controls/pokerArcadeCamera';
import { createPokerClub } from './controls/pokerClub';
import type { ClubView } from '../model/pokerCabinet';
import type { PokerQuality } from '../model/pokerQuality';
import type { PokerLighting } from '../model/pokerLighting';
import { avatarFlamesAge, pokerAvatarFlameDurationMs } from '../model/pokerAvatarFlames';
import { createPokerAvatarFlames } from './effects/pokerAvatarFlames';
import { setupPokerChristmas } from './christmas/pokerDecorations';
import { createConfetti } from './effects/pokerConfetti';
import { createSeatFurnitureBatches, PokerAvatar } from './avatars/pokerAvatar';
import { createDepartureRoute, type DepartureRoute } from './avatars/pokerDeparture';
import { releaseMeshes } from './materials/pokerMaterials';
import { defaultPreviewAppearance } from '../model/pokerPreviewAppearance';
import { daylightShadowLayer, makePokerEnvironment, roomCeilingY, roomHalfDepth, roomHalfWidth } from './environment/pokerEnvironment';
import { makePendantLights } from './environment/pokerTableLights';
import { createPokerCamera, type PokerCameraState } from './controls/pokerCamera';
import { createPokerRenderResolution, pokerGraphics } from './controls/pokerRenderResolution';
import { followPokerDaylight, lowSun, skyTint, windowDirection, type PokerDaylight } from './controls/pokerDaylight';
import { bindPropPointer, createPropPicker } from './controls/pokerRoomPicking';
import { createCornerSpider } from './props/pokerCornerSpider';
import { windowCleanerDuration } from './environment/pokerWindowCleaner';
import {
  archivedChipLimit, cardLength, cardThickness, chipThickness, createPotLayout, createTableChips,
  createVoteCards, personalPileTop, recentChipLimit, type PotChipPose,
} from './props/pokerPlayingPieces';
import { createPokerDealer } from './avatars/pokerDealer';
import { baseTableHalfWidth, deskHeight, feltHeight, makePokerFurniture, positionSeat, seatCard, tableHalfWidth, type PokerFurniture } from './environment/pokerFurniture';

const seatColors = [0x417fbd, 0xc66b40, 0x8570b3, 0xb94e66, 0xc2983e, 0x438777];

const mesh = (parent: Object3D, geometry: BufferGeometry, surface: Material | Material[],
  x: number, y: number, z: number) => {
  const object = new Mesh(geometry, surface);
  object.castShadow = object.receiveShadow = true;
  object.position.set(x, y, z);
  parent.add(object);
  return object;
};

const plaque = (parent: Object3D, width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * 768); canvas.height = Math.round(height * 768);
  const context = canvas.getContext('2d')!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const object = mesh(parent, new PlaneGeometry(width, height), new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }), 0, 0, 0);
  object.renderOrder = 3;
  object.castShadow = object.receiveShadow = false;
  let previous = '';
  return {
    object,
    paint(title: string, subtitle: string, style: 'normal' | 'self' | 'outlier' = 'normal', ready = false) {
      const key = JSON.stringify([title, subtitle, style, ready]);
      if (key === previous) return;
      previous = key;
      const w = canvas.width, h = canvas.height;
      context.clearRect(0, 0, w, h);
      const padding = Math.ceil(h * .17);
      const available = w - 2 * padding;
      const titleFont = `650 ${h * .5}px system-ui`;
      const detailFont = `550 ${h * .29}px system-ui`;
      context.textAlign = 'center'; context.textBaseline = 'middle';
      context.font = titleFont;
      let visibleTitle = title;
      while (context.measureText(visibleTitle).width > available && visibleTitle.length > 2)
        visibleTitle = visibleTitle.slice(0, -2) + '…';
      const titleWidth = context.measureText(visibleTitle).width;
      context.font = detailFont;
      const plateWidth = Math.min(w, Math.max(titleWidth, context.measureText(subtitle).width) + 2 * padding);
      context.beginPath(); context.roundRect((w - plateWidth) / 2, 1, plateWidth, h - 2, h * .18);
      const outlier = style === 'outlier';
      context.fillStyle = outlier ? '#f4be68' : ready ? 'rgba(14,67,61,.95)' : 'rgba(20,28,30,.92)'; context.fill();
      if (outlier) {
        context.strokeStyle = '#382615'; context.lineWidth = 2; context.stroke();
      }
      context.fillStyle = outlier ? '#382615' : style === 'self' ? '#ffe0a1' : '#f7f4ed';
      context.font = titleFont; context.fillText(visibleTitle, w / 2, h * .34);
      context.fillStyle = outlier ? '#382615' : ready ? '#abf7da' : '#e4e0d6'; context.font = detailFont;
      context.fillText(subtitle, w / 2, h * .76, available);
      texture.needsUpdate = true;
    },
  };
};

const makeSeat = (scene: Scene, color: number, furniture: PokerFurniture,
  chips: ReturnType<typeof createTableChips>, cards: ReturnType<typeof createVoteCards>) => {
  const actor = new PokerAvatar(scene, furniture);
  const shadow = furniture.walkingShadow.clone();
  shadow.material = shadow.material.clone();
  actor.add(shadow);
  const card = cards.make();
  const chip = chips.make(color);
  const stacks = chips.makeStacks(color);
  stacks.object.position.set(-.065, deskHeight, .43);
  actor.add(stacks.object);
  const name = plaque(scene, .49, .14);
  actor.visible = card.visible = chip.visible = name.object.visible = false;
  return {
    actor, shadow, chip, stacks, card, name, id: 0, slot: -1, lastName: '',
    departure: null as { startedAt: number; route: DepartureRoute } | null,
    voteLanding: new Vector3(), voteYaw: 0,
    hasVoted: false, value: null as string | null, launch: 0, flip: 0,
    lastSipRound: 0, sipStartedAt: null as number | null,
    setColor(color: number) { chip.color = color; stacks.setColor(color); },
  };
};

export const createPokerRoom3D = (
  viewport: HTMLElement,
  voteStrip: HTMLElement,
  onUnavailable: () => void,
  onCommand: (action: WorldCommand | ArcadeGame | ClubView, value?: string) => void,
  onCameraState: (state: PokerCameraState) => void,
  onDeparture: (names: string[], version: number) => void,
  initialQuality: PokerQuality = 'auto',
  initialLighting: PokerLighting = 'local',
) => {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('webgl2', { alpha: false, antialias: true });
  if (!context) throw new Error('WebGL 2 is unavailable');

  const renderer = new WebGLRenderer({ canvas, context });
  const mobile = matchMedia('(pointer: coarse)').matches;
  let quality = initialQuality;
  let graphics = pokerGraphics(quality, mobile);
  const maxBufferSize: number = context.getParameter(context.MAX_RENDERBUFFER_SIZE);
  const resolutionForMode = () => createPokerRenderResolution(graphics.pixels, maxBufferSize,
    (w, h, ratio) => renderer.setDrawingBufferSize(w, h, ratio), quality === 'auto');
  let resolution = resolutionForMode();
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x131520);
  const scene = new Scene();
  scene.background = new Color(0x131520);
  scene.fog = new Fog(0x131520, 30, 65);
  // Pre-filtered room reflections give metal and painted shells broad highlights.
  // Generated once, with no network assets or per-frame reflection captures.
  const reflectionRoom = new RoomEnvironment();
  const reflectionGenerator = new PMREMGenerator(renderer);
  const reflections = reflectionGenerator.fromScene(reflectionRoom, .06, .1, 100, { size: 64 });
  scene.environment = reflections.texture;
  scene.environmentIntensity = .14;
  reflectionRoom.dispose();
  reflectionGenerator.dispose();
  const camera = new PerspectiveCamera(36, 1, .1, 100);
  camera.position.set(1.6, 8.05, 10.6);
  viewport.append(canvas);
  const skyLight = new HemisphereLight(0xa6c8ff, 0x855640);
  scene.add(skyLight);
  const key = new DirectionalLight(0x89b8ff);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(graphics.shadowSize);
  key.shadow.radius = 2;
  key.shadow.camera.layers.enable(daylightShadowLayer);
  const fitShadows = (table: number) => {
    const radius = Math.hypot(roomHalfWidth(table), roomHalfDepth, roomCeilingY) + .1;
    Object.assign(key.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: .5, far: 32 });
    key.shadow.camera.updateProjectionMatrix();
  };
  fitShadows(baseTableHalfWidth);
  key.shadow.normalBias = .008;
  key.shadow.bias = -.0001;
  scene.add(key);

  let frame = 0;
  let stopped = false;
  let preparing = true;
  let inView = true;
  const invalidate = () => {
    if (!frame && !preparing && !stopped && inView && !document.hidden) frame = requestAnimationFrame(draw);
  };

  const environment = makePokerEnvironment(scene, invalidate);
  const arcade = createArcadeCamera(camera, environment.arcadeFrames, environment.setArcadeStretch, viewport);
  const pendants = makePendantLights(scene, environment.ceiling);
  const furniture = makePokerFurniture(scene, invalidate);
  const seatFurniture = createSeatFurnitureBatches(scene);
  let seatingChanged = true;
  const chipSet = createTableChips(scene, seatColors);
  const cardSet = createVoteCards(scene, furniture.cardBack);
  let cardsDirty = false;
  const dealer = createPokerDealer(scene, furniture.chair, roomCeilingY);
  const christmas = setupPokerChristmas(scene, furniture, environment, () => {
    renderer.shadowMap.needsUpdate = true;
    invalidate();
  }, () => onCommand('santa-hat'), {
    walls: environment.walls, fridge: environment.fridge.target, headSocket: dealer.headSocket,
  });
  const seats: ReturnType<typeof makeSeat>[] = [];
  let halfWidth = baseTableHalfWidth;
  const sipDuration = 1800;

  const clearSeat = (seat: typeof seats[number]) => {
    seatingChanged = true;
    seat.actor.visible = seat.name.object.visible = seat.card.visible = seat.chip.visible = false;
    seat.actor.vacate();
    cardsDirty = true;
    seat.shadow.visible = false;
    (seat.name.object.material as MeshBasicMaterial).opacity = 1;
    seat.id = 0;
    seat.departure = null;
    seat.hasVoted = false;
    seat.value = null;
    seat.lastSipRound = 0;
    seat.sipStartedAt = null;
  };

  const vacantSeat = () => {
    const vacant = seats.find(seat => seat.id === 0);
    if (vacant) return vacant;
    if (seats.length < 32) {
      const seat = makeSeat(scene, seatColors[0], furniture, chipSet, cardSet);
      seats.push(seat);
      return seat;
    }
    const oldest = seats.filter(seat => seat.departure)
      .sort((a, b) => a.departure!.startedAt - b.departure!.startedAt)[0];
    if (oldest) clearSeat(oldest);
    return oldest;
  };

  const updateActivity = () => {
    let leaving = 0, sipping = '';
    for (const seat of seats) {
      if (seat.departure) leaving++;
      if (seat.sipStartedAt !== null) sipping += (sipping ? ',' : '') + seat.id;
    }
    if (viewport.dataset.leavingPlayerCount !== String(leaving)) viewport.dataset.leavingPlayerCount = String(leaving);
    if (viewport.dataset.sippingPlayers !== sipping) viewport.dataset.sippingPlayers = sipping;
  };
  let pot: ReturnType<typeof createPotLayout> | undefined;
  const chips = Array.from({ length: recentChipLimit }, () => {
    const object = chipSet.make(seatColors[0]);
    object.rotation.order = 'YXZ';
    return { object, id: 0, start: new Vector3(), end: new Vector3(), yaw: 0, tilt: 0, launch: 0 };
  });
  const bank = Array.from({ length: archivedChipLimit }, () => chipSet.make(seatColors[0]));
  const setLanding = (target: Vector3, pose: PotChipPose) => {
    target.set(pose.x, feltHeight + pose.y, pose.z);
  };
  const bankLabel = plaque(scene, .32, .11);
  bankLabel.object.visible = false;
  bankLabel.object.position.set(-.54, feltHeight + .056, .26);
  bankLabel.object.rotation.x = -.28;
  let chipsDirty = true;
  let highestChip = 0;
  let initialSnapshot = true;
  let idleTimer = 0;
  let idleDueAt = 0;
  let lastShadowUpdate = -Infinity;
  let lastFrameAt = 0;
  let shadowWasMoving = false;
  let cameraMoved = false;
  let previousRound = 0;
  let width = 800, height = 650, trayHeight = 66;
  let localPlayerId = 0;
  let backstageOpen = false;
  let lightsOff = false;
  let daylight = 0;
  let lampLevel = 1;
  const applyLights = () => {
    // Daylight remains when someone flips the shared switch. At night, leave
    // enough blue spill from the window for silhouettes and card values.
    pendants.setIntensity(lampLevel * (1 - .34 * daylight));
    dealer.setLamp(lampLevel * (1 - .18 * daylight));
    skyLight.intensity = .26 + .12 * lampLevel + .87 * daylight;
    key.intensity = .36 + 2.55 * daylight;
    scene.environmentIntensity = .16 + .06 * lampLevel + .16 * daylight;
  };
  let lighting = initialLighting;
  let currentSky: PokerDaylight;
  let transition: { from: PokerDaylight; to: PokerDaylight; start: number } | undefined;
  const applySky = (sky: PokerDaylight) => {
    currentSky = sky;
    daylight = sky.daylight;
    environment.setDaylight(daylight, sky.dusk, sky.azimuth);
    const warmth = lowSun(sky);
    skyLight.color.copy(skyTint(0x88adff, 0xd8eaff, 0xffb49a, sky))
      .lerp(new Color(sky.azimuth > 0 ? 0xffc490 : 0xffe1bf), .72 * warmth);
    key.color.copy(skyTint(0x83aaff, 0xffedcd, 0xffa363, sky))
      .lerp(new Color(sky.azimuth > 0 ? 0xffa657 : 0xffcd86), warmth);
    key.position.copy(windowDirection(sky)).multiplyScalar(16);
    scene.background = skyTint(0x10121f, 0x444f61, 0x352738, sky);
    scene.fog!.color.copy(scene.background);
    applyLights();
  };
  const syncSky = (sky: PokerDaylight) => {
    transition = undefined;
    applySky(sky);
    renderer.shadowMap.needsUpdate = true;
    invalidate();
  };
  let stopClock = followPokerDaylight(syncSky, lighting);
  let cleanerVisitId: number | undefined;
  let cleanerEndsAt = 0;
  let flameEventId: number | undefined;
  let flamingPlayer = 0;
  let flameFrameAt = 0;
  let flameEndsAt = 0;
  const avatarFlames = createPokerAvatarFlames();
  let confetti: ReturnType<typeof createConfetti> | undefined;
  let confettiId: number | undefined;
  const clearAvatarFlames = () => {
    avatarFlames.stop();
    avatarFlames.group.removeFromParent();
    flamingPlayer = 0;
    delete viewport.dataset.flamingPlayer;
  };
  let commandsPending = false;
  let lastRoom: RoomState | undefined;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
  const cameraInput = createPokerCamera(camera, canvas, viewport, () => {
    cameraMoved = true;
    invalidate();
  }, onCameraState, christmas.isActive);
  const spider = createCornerSpider(scene, environment.coffeeWall, () =>
    seats.find(seat => seat.id === localPlayerId)?.actor.getEye() ?? null);
  const touchSpider = () => {
    spider.jump(performance.now());
    invalidate();
  };
  const club = createPokerClub(camera, environment, open => onCommand('cabinet', open ? 'open' : 'close'), onCommand);
  const pick = createPropPicker(scene, camera, [
    ...club.props,
    ...arcadeGames.map(({ id }) => ({
      mesh: environment.arcadeFrames[id], activate: () => onCommand(id),
    })),
    ...dealer.screens.map(mesh => ({ mesh, doubleTap: true, activate: () => onCommand('confetti') })),
    { mesh: environment.secretLever, activate: () => onCommand('backstage') },
    { mesh: environment.lightSwitch, activate: () => onCommand('lights') },
    { mesh: environment.windowPane, doubleTap: true, activate: () => onCommand('window-cleaner') },
    { mesh: spider.target, activate: touchSpider },
  ], christmas.gifts);
  const releasePropPointer = bindPropPointer(canvas, (x, y) => {
    if (commandsPending) return null;
    const strip = voteStrip.getBoundingClientRect();
    if (x >= strip.left && x <= strip.right && y >= strip.top && y <= strip.bottom) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height || x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return null;
    return pick((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
  });

  const syncPlayerView = () => {
    for (const seat of seats) {
      const ownView = cameraInput.firstPerson && seat.id === localPlayerId;
      seat.actor.setFirstPerson(ownView);
      seat.name.object.visible = seat.id !== 0 && !ownView;
    }
  };

  let requestedWidth = halfWidth;
  let onlyEndSeats = true;
  const fitTable = (nextWidth: number, now: number) => {
    if (nextWidth !== halfWidth) {
      const extension = nextWidth - halfWidth;
      halfWidth = nextWidth;
      seatingChanged = true;
      cardsDirty = true;
      chipsDirty = true;
      renderer.shadowMap.needsUpdate = true;
      furniture.setHalfWidth(halfWidth);
      environment.setHalfWidth(halfWidth);
      christmas.fit(halfWidth);
      pendants.fit(halfWidth);
      fitShadows(halfWidth);
      for (const seat of seats) {
        if (!seat.id) continue;
        const { departure, actor, slot } = seat;
        if (!departure) {
          positionSeat(actor, slot, halfWidth);
          if (seat.id === localPlayerId && slot < 2) cameraInput.setSeat(actor.getEye());
          continue;
        }
        // A new leaf moves the end chairs. Walkers still rounding that end
        // take the longer aisle at the same stride, without restarting.
        const { route, startedAt } = departure;
        const pose = route.sample(route.progress(now - startedAt));
        const worldZ = actor.position.z + pose.z * Math.cos(actor.rotation.y) - pose.x * Math.sin(actor.rotation.y);
        if (worldZ > 1.55 || actor.position.z > 0) continue;
        positionSeat(actor, slot, halfWidth);
        const wider = createDepartureRoute(actor, halfWidth, roomHalfDepth);
        if (worldZ > -1.35 && pose.distance > .6 && slot >= 2)
          departure.startedAt -= route.travelMs(extension);
        departure.route = wider;
      }
    }
    cameraInput.resize(width, height, trayHeight, 12, halfWidth, onlyEndSeats);
  };

  const alignLabel = (seat: typeof seats[number]) => {
    const label = seat.name.object;
    if (!label.visible) return;
    seat.actor.placeName(label.position);
    label.quaternion.copy(camera.quaternion);
    // Keep distant names legible while leaving room between adjacent seats.
    const pixelsPerMetre = height * camera.projectionMatrix.elements[5] / (2 * camera.position.distanceTo(label.position));
    const scale = MathUtils.clamp(26 / (.14 * pixelsPerMetre), 1, 1.48);
    label.scale.setScalar(scale);
    label.position.y += (scale - 1) * .075;
  };

  const placeSeats = () => {
    seatFurniture.place(seats.filter(seat => seat.id && !seat.departure).map(seat => seat.actor));
    seatFurniture.updateView(camera, cameraInput.firstPerson);
    renderer.shadowMap.needsUpdate = true;
    seatingChanged = false;
  };

  const draw = (now: number) => {
    frame = 0;
    window.clearTimeout(idleTimer);
    if (stopped || document.hidden || !inView) return;
    if (flamingPlayer) {
      if (!avatarFlames.update(Math.max(0, now - flameFrameAt) / 1000, !motion.matches)) clearAvatarFlames();
      flameFrameAt = now;
    }
    const flamesMoving = flamingPlayer !== 0 && !motion.matches;
    const confettiTime = confetti?.update(now, motion.matches) ?? Infinity;
    const effectsMoving = flamesMoving || (Number.isFinite(confettiTime) && !motion.matches);
    let moving = false, chipMoving = false, cardMoving = false, activityChanged = false;
    if (transition) {
      const { from, to, start } = transition;
      const t = motion.matches ? 1 : MathUtils.smoothstep(now - start, 0, 360);
      applySky({
        daylight: MathUtils.lerp(from.daylight, to.daylight, t),
        dusk: MathUtils.lerp(from.dusk, to.dusk, t),
        azimuth: MathUtils.lerp(from.azimuth, to.azimuth, t),
      });
      if (t === 1) transition = undefined;
      else moving = true;
      if (t === 1 || now - lastShadowUpdate >= graphics.shadowInterval) renderer.shadowMap.needsUpdate = true;
    }
    const target = lightsOff ? 0 : 1;
    if (lampLevel !== target) {
      lampLevel = motion.matches || Math.abs(target - lampLevel) < .01
        ? target : MathUtils.damp(lampLevel, target, 16, Math.min(.09, Math.max(0, now - lastFrameAt) / 1000));
      applyLights();
      moving ||= lampLevel !== target;
    }
    lastFrameAt = now;
    // Keep the aisle and table under the departing players until the last
    // one clears the door, even when the final occupied extension empties.
    if (requestedWidth < halfWidth && !seats.some(seat => seat.departure)) fitTable(requestedWidth, now);
    const turning = cameraInput.advanceCamera(now, motion.matches);
    for (const seat of seats) {
      if (!seat.id) continue;
      if (seat.departure) {
        const { startedAt, route } = seat.departure;
        const progress = motion.matches ? 1 : route.progress(now - startedAt);
        if (progress >= 1) {
          clearSeat(seat);
          activityChanged = true;
          if (requestedWidth < halfWidth) moving = true;
          continue;
        }
        const pose = route.sample(progress);
        seat.actor.setDeparture(progress, pose);
        seat.shadow.visible = true;
        seat.shadow.position.set(pose.x, .003, pose.z);
        seat.shadow.material.opacity = MathUtils.smoothstep(progress, .12, .26) * pose.fade;
        alignLabel(seat);
        (seat.name.object.material as MeshBasicMaterial).opacity = pose.fade;
        moving = true;
        continue;
      }
      seat.actor.setIdle(motion.matches ? null : now, seat.id);
      if (seat.sipStartedAt !== null) {
        const progress = motion.matches ? 1 : MathUtils.clamp((now - seat.sipStartedAt) / sipDuration, 0, 1);
        seat.actor.setSip(progress);
        if (progress === 1) {
          seat.sipStartedAt = null;
          activityChanged = true;
        }
        else moving = true;
      }
      alignLabel(seat);
      if (chipsDirty) {
        const progress = !seat.hasVoted ? 0 : motion.matches ? 1 : MathUtils.clamp((now - seat.launch) / 620, 0, 1);
        if (progress < 1) {
          seat.stacks.object.localToWorld(seat.chip.position.set(0, personalPileTop + chipThickness / 2, 0));
          if (seat.hasVoted) {
            seat.chip.position.lerp(seat.voteLanding, progress);
            seat.chip.position.y += Math.sin(progress * Math.PI) * .12;
            chipMoving = true;
          }
          seat.chip.rotation.set(progress * Math.PI * 2, progress * seat.voteYaw, 0, 'YXZ');
        } else {
          seat.chip.position.copy(seat.voteLanding);
          seat.chip.rotation.set(0, seat.voteYaw, 0, 'YXZ');
        }
      }
      if (cardsDirty && seat.card.visible) {
        const progress = seat.value === null ? 0 : motion.matches ? 1 : MathUtils.clamp((now - seat.flip) / 440, 0, 1);
        seat.actor.localToWorld(seat.card.position.set(seatCard.x, 0, seatCard.z));
        seat.card.position.y = feltHeight + cardThickness / 2 + .0006 + Math.sin(progress * Math.PI) * (cardLength / 2 + .012);
        seat.card.rotation.y = seat.actor.rotation.y + Math.PI;
        seat.card.rotation.x = (.5 - progress) * Math.PI;
        cardMoving ||= seat.value !== null && progress < 1;
      }
    }
    if (activityChanged) updateActivity();
    if (cardsDirty) {
      cardSet.update();
      cardsDirty = cardMoving;
      moving ||= cardMoving;
    }
    if (chipsDirty) {
      for (const chip of chips) {
        if (!chip.object.visible) continue;
        const progress = motion.matches ? 1 : MathUtils.clamp((now - chip.launch) / 850, 0, 1);
        if (progress < 1) {
          const flight = Math.min(1, progress / .84);
          const bounce = Math.max(0, (progress - .84) / .16);
          chip.object.position.lerpVectors(chip.start, chip.end, flight);
          chip.object.position.y += 4 * (.30 * flight * (1 - flight) + .011 * bounce * (1 - bounce));
          chip.object.rotation.set(flight * (Math.PI * 4 + chip.tilt), chip.yaw, 0);
          chipMoving = true;
        } else {
          chip.object.position.copy(chip.end);
          chip.object.rotation.set(chip.tilt, chip.yaw, 0);
        }
      }
      chipSet.update();
      chipsDirty = chipMoving;
    }
    moving ||= chipMoving;

    const renderCamera = club.update(now, motion.matches, width, height)
      ?? arcade.update(now, motion.matches, width, height);
    const doorMoving = environment.update(renderCamera, now);
    christmas.update(now, motion.matches, renderCamera);
    const spiderMoving = spider.update(now, camera, cameraInput.firstPerson, motion.matches);
    const cleanerVisiting = environment.updateWindowCleaner(now, motion.matches);
    if (seatingChanged) placeSeats();
    else if (turning || cameraMoved) seatFurniture.updateView(camera, cameraInput.firstPerson);
    const scoreboardPageIn = dealer.tick(now, environment.ceiling.visible);
    moving ||= club.moving || arcade.moving || turning || doorMoving || spiderMoving || (cleanerVisiting && !motion.matches);
    resolution.frame(now, moving || cameraMoved || effectsMoving, idleDueAt ? now - idleDueAt : undefined);
    idleDueAt = 0;
    cameraMoved = false;
    renderer.setViewport(0, 0, width, height);
    // Subtle idle glances and twinkling lights can reuse the depth map.
    // Refresh on actual changes, including the final frame of a moving pose.
    const shadowMoving = club.shadowsMoving || doorMoving || seats.some(seat => seat.departure || seat.sipStartedAt !== null);
    if ((shadowMoving && now - lastShadowUpdate >= graphics.shadowInterval) ||
        (shadowWasMoving && !shadowMoving))
      renderer.shadowMap.needsUpdate = true;
    if (renderer.shadowMap.needsUpdate) lastShadowUpdate = now;
    shadowWasMoving = shadowMoving;
    renderer.render(scene, renderCamera);
    if (moving || effectsMoving) invalidate();
    else if (renderCamera === camera && !motion.matches && seats.some(seat => seat.id !== 0)) {
      const interval = 1000 / graphics.idleFps;
      idleDueAt = now + interval;
      idleTimer = window.setTimeout(invalidate, interval);
    } else if (resolution.needsRestFrame)
      idleTimer = window.setTimeout(invalidate, 360);
    else {
      const nextWake = Math.min(scoreboardPageIn, confettiTime, cleanerVisiting ? Math.max(1, cleanerEndsAt - now) : Infinity,
        flamingPlayer ? Math.max(1, flameEndsAt - now) : Infinity);
      if (Number.isFinite(nextWake)) idleTimer = window.setTimeout(invalidate, Math.ceil(nextWake));
    }
  };


  const fitCanvas = () => {
    const w = viewport.clientWidth, h = viewport.clientHeight;
    if (!w || !h) return;
    const changed = resolution.resize(w, h, Math.min(graphics.dpr, window.devicePixelRatio || 1));
    const tray = h - voteStrip.offsetTop;
    if (!changed && trayHeight === tray) return;
    width = w; height = h;
    trayHeight = tray;
    cameraInput.resize(width, height, trayHeight, 12, halfWidth);
    invalidate();
  };
  const resize = new ResizeObserver(fitCanvas);
  resize.observe(viewport);
  resize.observe(voteStrip);
  window.addEventListener('resize', fitCanvas);
  const syncVisibility = () => {
    if (inView && !document.hidden) {
      invalidate();
    } else {
      cancelAnimationFrame(frame);
      window.clearTimeout(idleTimer);
      frame = idleDueAt = 0;
    }
  };
  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncVisibility();
  });
  visibility.observe(viewport);
  document.addEventListener('visibilitychange', syncVisibility);
  const onMotionPreference = () => {
    if (motion.matches) {
      environment.setBackstageOpen(backstageOpen, performance.now(), true);
      renderer.shadowMap.needsUpdate = true;
    }
    invalidate();
  };
  motion.addEventListener('change', onMotionPreference);
  canvas.addEventListener('webglcontextlost', onUnavailable);

  return {
    async prepare() {
      // Submit the room's shader variants together. Keep the loading UI
      // responsive while the driver compiles them, before the first draw.
      if (seatingChanged) placeSeats();
      if (renderer.extensions.has('KHR_parallel_shader_compile')) {
        await renderer.compileAsync(scene, camera);
      }
      preparing = false;
      invalidate();
    },
    tapPillow: club.tap,
    focusClub(view: ClubView | null, fridgeUnlocked: boolean) {
      club.focus(view, fridgeUnlocked, performance.now());
      // Restore the picking projection before a click can follow closing the note.
      // ResizeObserver alone can run one frame later than the layout change.
      if (!view) {
        fitCanvas();
        camera.updateMatrixWorld();
      }
      renderer.shadowMap.needsUpdate = true;
      invalidate();
    },
    focusArcade(game: ArcadeGame | null) {
      arcade.focus(game, performance.now());
      invalidate();
    },
    setLighting(next: PokerLighting) {
      if (next === lighting) return;
      lighting = next;
      stopClock();
      let first = true;
      stopClock = followPokerDaylight(sky => {
        if (first && currentSky && !motion.matches) {
          transition = { from: currentSky, to: sky, start: performance.now() };
          invalidate();
        } else syncSky(sky);
        first = false;
      }, lighting);
    },
    setQuality(next: PokerQuality) {
      if (quality === next) return;
      quality = next;
      graphics = pokerGraphics(quality, mobile);
      if (key.shadow.mapSize.x !== graphics.shadowSize) {
        key.shadow.mapSize.setScalar(graphics.shadowSize);
        key.shadow.map?.dispose();
        key.shadow.map = null;
        renderer.shadowMap.needsUpdate = true;
      }
      resolution = resolutionForMode();
      fitCanvas();
    },
    update(room: RoomState, pending: boolean) {
      commandsPending = pending;
      if (room === lastRoom) return;
      lastRoom = room;
      environment.setArcadeBoard(wallMatch(room.ticTacToe, room.playerId)?.board ?? null);
      const results = getDealerResults(room);
      const now = performance.now();
      const layout = pot ??= createPotLayout(room.code);
      localPlayerId = room.playerId;
      if (room.round !== previousRound) {
        previousRound = room.round;
        seats.forEach(seat => { seat.hasVoted = false; seat.value = null; });
        chipsDirty = cardsDirty = true;
      }
      const count = Math.min(32, room.players.length);
      viewport.dataset.playerCount = String(count);
      const players = room.players.slice(0, count);
      const activeIds = new Set(players.map(player => player.id));
      const slots = players.map((player, index) => player.seatIndex ?? index);
      requestedWidth = tableHalfWidth(Math.max(-1, ...slots));
      onlyEndSeats = slots.every(slot => slot < 2);
      fitTable(Math.max(requestedWidth, halfWidth), now);
      const departures: string[] = [];
      for (const seat of seats) {
        if (!seat.id || activeIds.has(seat.id)) continue;
        // A new arrival may reclaim a chair before its departure animation has finished.
        if (slots.includes(seat.slot)) {
          if (!seat.departure) departures.push(seat.lastName);
          clearSeat(seat);
          continue;
        }
        if (seat.departure) continue;
        departures.push(seat.lastName);
        seat.card.visible = seat.chip.visible = seat.stacks.object.visible = false;
        seat.sipStartedAt = null;
        seat.hasVoted = false;
        seat.value = null;
        if (motion.matches) clearSeat(seat);
        else {
          seatingChanged = true;
          seat.departure = { startedAt: now, route: createDepartureRoute(seat.actor, halfWidth, roomHalfDepth) };
          seat.name.paint(seat.lastName, 'LEFT THE ROOM');
        }
      }
      players.forEach((player, index) => {
        let seat = seats.find(seat => seat.id === player.id);
        if (!seat) {
          seat = vacantSeat();
          if (!seat) return;
          seatingChanged = true;
          seat.actor.name = 'Player ' + player.id;
          seat.setColor(seatColors[(player.id - 1) % seatColors.length]);
          seat.id = player.id;
        } else if (seat.departure) {
          seatingChanged = true;
          seat.departure = null;
          seat.actor.setDeparture(0);
          seat.shadow.visible = false;
          (seat.name.object.material as MeshBasicMaterial).opacity = 1;
        }
        seat.actor.visible = seat.name.object.visible = true;
        if (seat.slot !== slots[index]) seatingChanged = true;
        seat.slot = slots[index];
        const votePose = layout.vote(seat.slot);
        setLanding(seat.voteLanding, votePose);
        seat.voteYaw = votePose.yaw;
        positionSeat(seat.actor, seat.slot, halfWidth);
        if (seat.actor.dress(player.appearance ?? defaultPreviewAppearance)) renderer.shadowMap.needsUpdate = true;
        // The opening room snapshot is a baseline. Subsequent polls can
        // include a player who joined and voted in the same interval.
        const sipRound = player.lastSipRound ?? (player.hasVoted ? room.round : seat.lastSipRound);
        if (!initialSnapshot && sipRound > seat.lastSipRound && !motion.matches) seat.sipStartedAt = now;
        seat.lastSipRound = sipRound;
        if (player.hasVoted && !seat.hasVoted) seat.launch = initialSnapshot ? now - 620 : now;
        const value = room.revealed && player.hasVoted ? player.vote : null;
        const outlier = value !== null && results?.outlierCards.has(value) === true;
        if (player.hasVoted !== seat.hasVoted) chipsDirty = cardsDirty = true;
        const previousPrint = seat.card.print;
        cardSet.print(seat.card, value, outlier);
        if (previousPrint !== seat.card.print) cardsDirty = true;
        if (value !== null && value !== seat.value) seat.flip = initialSnapshot ? now - 440 : now;
        seat.id = player.id;
        seat.lastName = player.name;
        seat.hasVoted = seat.card.visible = player.hasVoted;
        seat.stacks.object.visible = seat.chip.visible = true;
        seat.value = value;
        const own = player.id === room.playerId;
        seat.name.paint(player.name,
          [outlier && 'Outlier', own && 'You', player.id === room.hostId && 'Host',
            value ?? (player.hasVoted ? 'Ready' : 'Thinking')].filter(Boolean).join(' · '),
          outlier ? 'outlier' : own ? 'self' : 'normal', player.hasVoted);
      });
      updateActivity();
      const ownSeat = seats.find(seat => seat.id === localPlayerId && !seat.departure);
      club.sync(!!room.cabinetOpen, initialSnapshot, now);
      const ownEye = ownSeat?.actor.getEye() ?? null;
      const peer = count === 2 ? seats.find(seat => seat.id && seat.id !== localPlayerId && !seat.departure) : null;
      const focus = dealer.eye.clone();
      const peerEye = peer?.actor.getEye();
      if (peerEye) focus.lerp(peerEye, .68);
      else if (ownSeat && count > 2) {
        // On a long side, looking straight at the dealer can point through the next player's head.
        // Start facing across the felt, partway toward the centre of the game.
        ownSeat.actor.localToWorld(focus.set(0, 1.27, 2.4));
        focus.x *= .55;
        focus.z *= .55;
      }
      cameraInput.setSeat(ownEye, focus);
      const off = room.lightsOff === true;
      if (initialSnapshot || off !== lightsOff) {
        lightsOff = off;
        if (initialSnapshot || motion.matches) lampLevel = off ? 0 : 1;
        environment.setSwitchOff(off);
        applyLights();
      }
      const burst = room.confetti;
      if (burst && burst.id !== confettiId) {
        confettiId = burst.id;
        if (!confetti) {
          confetti = createConfetti();
          scene.add(confetti.mesh);
        }
        confetti.start((burst.receivedAt ?? now) - burst.elapsedMs);
      }
      const visit = room.windowCleaner;
      if (visit && visit.id !== cleanerVisitId) {
        cleanerVisitId = visit.id;
        const started = (visit.receivedAt ?? now) - visit.elapsedMs;
        cleanerEndsAt = started + windowCleanerDuration;
        if (now < cleanerEndsAt) environment.playWindowCleaner(started);
      }
      const flames = room.avatarFlames;
      if (flamingPlayer && (!flames || !activeIds.has(flamingPlayer))) clearAvatarFlames();
      if (flames && flames.id !== flameEventId) {
        flameEventId = flames.id;
        const target = seats.find(seat => seat.id === flames.playerId && !seat.departure);
        const age = avatarFlamesAge(flames, now);
        if (target && age < pokerAvatarFlameDurationMs) {
          target.actor.add(avatarFlames.group);
          avatarFlames.start(age / 1000);
          flamingPlayer = target.id;
          flameFrameAt = now;
          flameEndsAt = now + pokerAvatarFlameDurationMs - age;
          viewport.dataset.flamingPlayer = String(target.id);
        }
      }
      const open = room.backstageOpen === true;
      if (initialSnapshot || open !== backstageOpen) {
        backstageOpen = open;
        environment.setBackstageOpen(open, now, initialSnapshot || motion.matches);
        renderer.shadowMap.needsUpdate = true;
      }
      syncPlayerView();

      const events = room.chipTosses ?? [];
      const archived = Math.max(0, (room.chipTossCount ?? 0) - events.length);
      const retained = new Set(events.map(event => event.id));
      for (const chip of chips) {
        if (chip.id && !retained.has(chip.id)) {
          chip.id = 0;
          chip.object.visible = false;
          chipsDirty = true;
        }
      }
      for (const event of events) {
        const present = chips.find(chip => chip.id === event.id);
        const chip = present ?? chips.find(item => !item.id);
        if (!chip) break;
        if (present) continue;
        chipsDirty = true;
        const pose = layout.toss(event.id);
        setLanding(chip.end, pose);
        chip.yaw = pose.yaw;
        chip.tilt = pose.tilt;
        chip.id = event.id;
        chip.object.visible = true;
        const source = seats.find(seat => seat.id === event.playerId && !seat.departure);
        if (source) source.stacks.object.localToWorld(chip.start.set(0,
          personalPileTop + chipThickness / 2 + (source.hasVoted ? 0 : chipThickness), 0));
        else chip.start.copy(chip.end);
        chip.launch = initialSnapshot || event.id <= highestChip ? now - 1000 : now;
        chip.object.color = seatColors[(event.playerId - 1) % seatColors.length];
      }
      // The API keeps only the latest players' colors. Older visible throws use a
      // consistent color and retain their resting places as the event window advances.
      bank.forEach((chip, index) => {
        const id = archived - index;
        chip.visible = id > 0;
        if (!chip.visible) return;
        const pose = layout.toss(id);
        setLanding(chip.position, pose);
        chip.rotation.set(pose.tilt, pose.yaw, 0, 'YXZ');
        chip.color = seatColors[(id - 1) % seatColors.length];
      });
      bankLabel.object.visible = archived > 0;
      bankLabel.paint(format.format(room.chipTossCount ?? 0), 'IN THE POT');
      highestChip = Math.max(highestChip, room.chipTossCount ?? 0);
      initialSnapshot = false;
      if (seatingChanged) chipsDirty = cardsDirty = true;
      dealer.update(room, results);
      if (departures.length) onDeparture(departures, room.version);
      invalidate();
    },
    setFirstPerson(value: boolean) {
      cameraInput.setFirstPerson(value);
      renderer.shadowMap.needsUpdate = true;
      syncPlayerView();
      invalidate();
    },
    touchSpider,
    zoomBy(factor: number) { cameraInput.zoomBy(factor); },
    viewSet(value: boolean) { cameraInput.viewSet(value && backstageOpen, performance.now(), motion.matches); },
    resetView() { cameraInput.resetView(); },
    dispose() {
      stopped = true;
      stopClock();
      cancelAnimationFrame(frame);
      window.clearTimeout(idleTimer);
      resize.disconnect();
      visibility.disconnect();
      window.removeEventListener('resize', fitCanvas);
      document.removeEventListener('visibilitychange', syncVisibility);
      motion.removeEventListener('change', onMotionPreference);
      canvas.removeEventListener('webglcontextlost', onUnavailable);
      releasePropPointer();
      spider.dispose();
      cameraInput.dispose();
      avatarFlames.dispose();
      confetti?.dispose();
      seatFurniture.dispose();
      christmas.dispose();
      dealer.dispose();
      chipSet.dispose();
      cardSet.dispose();
      for (const seat of seats) seat.actor.vacate();
      environment.dispose();
      releaseMeshes(scene);
      key.shadow.dispose();
      reflections.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      delete viewport.dataset.chipCount;
      delete viewport.dataset.playerCount;
      delete viewport.dataset.leavingPlayerCount;
      delete viewport.dataset.sippingPlayers;
      delete viewport.dataset.flamingPlayer;
    },
  };
};


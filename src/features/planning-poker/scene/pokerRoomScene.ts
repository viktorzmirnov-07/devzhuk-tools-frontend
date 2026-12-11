import {
  CanvasTexture, Color, DirectionalLight, Fog, Group,
  HemisphereLight, LatheGeometry, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene,
  ACESFilmicToneMapping, PCFShadowMap, PMREMGenerator, PointLight,
  SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { BufferGeometry, Material, Object3D } from 'three';
import type { RoomState } from '../api/pokerApi';
import { getDealerResults } from '../model/pokerRoundResults';
import type { WorldCommand } from '../model/worldCommand';
import { avatarFlamesAge, pokerAvatarFlameDurationMs } from '../model/pokerAvatarFlames';
import { createPokerAvatarFlames } from './effects/pokerAvatarFlames';
import { createSeatFurnitureBatches, PokerAvatar } from './avatars/pokerAvatar';
import { releaseMeshes } from './materials/pokerMaterials';
import { defaultPreviewAppearance } from '../model/pokerPreviewAppearance';
import { makePokerEnvironment, pendantRailZ, roomCeilingY } from './environment/pokerEnvironment';
import { createPokerCamera, type PokerCameraState } from './controls/pokerCamera';
import { createPokerRenderResolution } from './controls/pokerRenderResolution';
import { bindPropPointer, createPropPicker } from './controls/pokerRoomPicking';
import { createCornerSpider } from './props/pokerCornerSpider';
import { windowCleanerDuration } from './environment/pokerWindowCleaner';
import {
  archivedChipLimit, cardLength, cardThickness, chipThickness, createPotLayout, createTableChips,
  createVoteCard, personalPileTop, recentChipLimit, type PotChipPose,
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

const makePendantLights = (scene: Scene, ceiling: Group) => {
  const fixture = new Group();
  fixture.name = 'Ceiling pendant';
  const brass = new MeshStandardMaterial({ color: 0xb39a6f, metalness: .64, roughness: .36 });
  const enamel = new MeshStandardMaterial({ color: 0x364944, metalness: .32, roughness: .42 });
  const opalGlass = new MeshBasicMaterial({ color: 0xffe5bb });
  const turned = (profile: number[][]) => {
    return new LatheGeometry(profile.map(([radius, height]) => new Vector2(radius, height)), 32);
  };
  const hardware = turned([[.008, -.43], [.034, -.43], [.034, -.39], [.008, -.385],
    [.008, -.037], [.056, -.034], [.074, -.022], [.074, 0]]);
  const shade = turned([[.245, -.533], [.26, -.53], [.265, -.522], [.235, -.51],
    [.18, -.493], [.133, -.466], [.085, -.445], [.055, -.434], [.03, -.43]]);
  const diffuser = turned([[0, -.565], [.10, -.56], [.185, -.547], [.245, -.533]]);
  fixture.add(new Mesh(hardware, brass), new Mesh(shade, enamel), new Mesh(diffuser, opalGlass));

  // Each canopy meets a ceiling beam. The bulbs keep lighting the felt during a cutaway.
  const lamps = [-1, 1].map(side => {
    const pendant = fixture.clone();
    pendant.position.set(0, roomCeilingY - .079, side * pendantRailZ);
    ceiling.add(pendant);
    const light = new PointLight(0xffd6a1, 4, 8, 2);
    scene.add(light);
    return { side, pendant, light };
  });
  const fit = (tableHalfWidth: number) => {
    for (const { side, pendant, light } of lamps) {
      pendant.position.x = side * Math.max(1.38, tableHalfWidth * .59);
      light.position.copy(pendant.position);
      light.position.y -= .575;
    }
  };
  fit(baseTableHalfWidth);
  return {
    fit,
    setOff(off: boolean) {
      for (const { light } of lamps) light.intensity = off ? 0 : 4;
      opalGlass.color.setHex(off ? 0x716e68 : 0xffe5bb);
    },
  };
};

const plaque = (parent: Object3D, width: number, height: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * 768); canvas.height = Math.round(height * 768);
  const context = canvas.getContext('2d')!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const object = mesh(parent, new PlaneGeometry(width, height), new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }), 0, 0, 0);
  object.castShadow = object.receiveShadow = false;
  let previous = '';
  return {
    object,
    paint(title: string, subtitle: string, style: 'normal' | 'self' | 'outlier' = 'normal') {
      const key = JSON.stringify([title, subtitle, style]);
      if (key === previous) return;
      previous = key;
      const w = canvas.width, h = canvas.height;
      context.clearRect(0, 0, w, h);
      const padding = Math.ceil(h * .17);
      const available = w - 2 * padding;
      const titleFont = `650 ${h * .48}px system-ui`;
      const detailFont = `550 ${h * .27}px system-ui`;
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
      context.fillStyle = outlier ? '#f4be68' : 'rgba(24,33,34,.86)'; context.fill();
      if (outlier) {
        context.strokeStyle = '#382615'; context.lineWidth = 2; context.stroke();
      }
      context.fillStyle = outlier ? '#382615' : style === 'self' ? '#ffe0a1' : '#f7f4ed';
      context.font = titleFont; context.fillText(visibleTitle, w / 2, h * .34);
      context.fillStyle = outlier ? '#382615' : '#e4e0d6'; context.font = detailFont;
      context.fillText(subtitle, w / 2, h * .76, available);
      texture.needsUpdate = true;
    },
  };
};

const makeSeat = (scene: Scene, color: number, furniture: PokerFurniture, chips: ReturnType<typeof createTableChips>) => {
  const actor = new PokerAvatar(scene, furniture);
  const { card, drawVote } = createVoteCard(furniture.cardBack);
  scene.add(card);
  const chip = chips.make(color);
  const stacks = chips.makeStacks(color);
  stacks.object.position.set(-.065, deskHeight, .43);
  actor.add(stacks.object);
  const name = plaque(scene, .49, .14);
  actor.visible = card.visible = chip.visible = name.object.visible = false;
  return {
    actor, chip, stacks, card, name, id: 0, slot: -1, lastName: '', departedAt: null as number | null,
    voteLanding: new Vector3(), voteYaw: 0,
    hasVoted: false, value: null as string | null, outlier: false, launch: 0, flip: 0,
    lastSipRound: 0, sipStartedAt: null as number | null,
    setColor(color: number) { chip.color = color; stacks.setColor(color); },
    drawVote,
  };
};

export const createPokerRoom3D = (
  viewport: HTMLElement,
  voteStrip: HTMLElement,
  onUnavailable: () => void,
  onCommand: (action: WorldCommand, value?: string) => void,
  onCameraState: (state: PokerCameraState) => void,
  onDeparture: (names: string[], version: number) => void,
) => {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('webgl2', { alpha: false, antialias: true });
  if (!context) throw new Error('WebGL 2 is unavailable');

  const renderer = new WebGLRenderer({ canvas, context });
  const mobile = matchMedia('(pointer: coarse)').matches;
  const pixelBudget = mobile ? 4_194_304 : 8_294_400;
  const maxBufferSize: number = context.getParameter(context.MAX_RENDERBUFFER_SIZE);
  const resolution = createPokerRenderResolution(pixelBudget, maxBufferSize,
    (w, h, ratio) => renderer.setDrawingBufferSize(w, h, ratio));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x36333b);
  const scene = new Scene();
  scene.background = new Color(0x36333b);
  scene.fog = new Fog(0x36333b, 30, 65);
  // Pre-filtered room reflections give metal and painted shells broad highlights.
  // Generated once, with no network assets or per-frame reflection captures.
  const reflectionRoom = new RoomEnvironment();
  const reflectionGenerator = new PMREMGenerator(renderer);
  const reflections = reflectionGenerator.fromScene(reflectionRoom, .06, .1, 100, { size: 64 });
  scene.environment = reflections.texture;
  scene.environmentIntensity = .35;
  reflectionRoom.dispose();
  reflectionGenerator.dispose();
  const camera = new PerspectiveCamera(36, 1, .1, 100);
  camera.position.set(1.6, 8.05, 10.6);
  viewport.append(canvas);
  const skyLight = new HemisphereLight(0xe2e9f5, 0x9a8166, .9);
  scene.add(skyLight);
  const key = new DirectionalLight(0xffe2bf, 2.05);
  key.position.set(2.8, 6.7, -6.1);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(mobile ? 1024 : 2048);
  key.shadow.radius = 2;
  key.shadow.intensity = .65;
  Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: .5, far: 25 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias = .008;
  key.shadow.bias = -.0001;
  scene.add(key);
  const fill = new DirectionalLight(0xc4d9f6, 1.15);
  fill.position.set(-3, 4.5, 5);
  scene.add(fill);

  let frame = 0;
  let stopped = false;
  let inView = true;
  const invalidate = () => {
    if (!frame && !stopped && inView && !document.hidden) frame = requestAnimationFrame(time => draw(time));
  };

  const environment = makePokerEnvironment(scene, invalidate);
  const pendants = makePendantLights(scene, environment.ceiling);
  const furniture = makePokerFurniture(scene, invalidate);
  const seatFurniture = createSeatFurnitureBatches(scene);
  let seatingChanged = true;
  const chipSet = createTableChips(scene, seatColors);
  const dealer = createPokerDealer(scene, furniture.chair, roomCeilingY);
  const seats: ReturnType<typeof makeSeat>[] = [];
  let halfWidth = baseTableHalfWidth;
  const departureDuration = 1600;
  const sipDuration = 1800;

  const clearSeat = (seat: typeof seats[number]) => {
    seatingChanged = true;
    seat.actor.visible = seat.name.object.visible = seat.card.visible = seat.chip.visible = false;
    seat.actor.vacate();
    (seat.name.object.material as MeshBasicMaterial).opacity = 1;
    seat.id = 0;
    seat.departedAt = null;
    seat.hasVoted = false;
    seat.value = null;
    seat.outlier = false;
    seat.lastSipRound = 0;
    seat.sipStartedAt = null;
  };

  const vacantSeat = () => {
    const vacant = seats.find(seat => seat.id === 0);
    if (vacant) return vacant;
    if (seats.length < 32) {
      const seat = makeSeat(scene, seatColors[0], furniture, chipSet);
      seats.push(seat);
      return seat;
    }
    const oldest = seats.filter(seat => seat.departedAt !== null)
      .sort((a, b) => a.departedAt! - b.departedAt!)[0];
    if (oldest) clearSeat(oldest);
    return oldest;
  };

  const updateDepartureCount = () => {
    viewport.dataset.leavingPlayerCount = String(seats.filter(seat => seat.departedAt !== null).length);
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
  let lastShadowUpdate = -Infinity;
  let wasMoving = false;
  let cameraMoved = false;
  let previousRound = 0;
  let width = 800, height = 650, trayHeight = 66;
  let localPlayerId = 0;
  let backstageOpen = false;
  let lightsOff = false;
  let cleanerVisitId: number | undefined;
  let cleanerEndsAt = 0;
  let flameEventId: number | undefined;
  let flamingPlayer = 0;
  let flameFrameAt = 0;
  let flameEndsAt = 0;
  const avatarFlames = createPokerAvatarFlames();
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
  }, onCameraState);
  const spider = createCornerSpider(scene, environment.coffeeWall, () =>
    seats.find(seat => seat.id === localPlayerId)?.actor.getEye() ?? null);
  const touchSpider = () => {
    spider.jump(performance.now());
    invalidate();
  };
  const pick = createPropPicker(scene, camera, [
    { mesh: environment.secretLever, title: 'secret lever', activate: () => onCommand('backstage') },
    { mesh: environment.lightSwitch, title: 'Light switch', activate: () => onCommand('lights') },
    { mesh: environment.windowPane, title: 'Knock twice on the window', doubleTap: true, activate: () => onCommand('window-cleaner') },
    { mesh: spider.target, title: 'Touch the spider', activate: touchSpider },
  ]);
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

  const draw = (now: number) => {
    frame = 0;
    window.clearTimeout(idleTimer);
    if (stopped || document.hidden || !inView) return;
    if (flamingPlayer) {
      if (!avatarFlames.update(Math.max(0, now - flameFrameAt) / 1000, !motion.matches)) clearAvatarFlames();
      flameFrameAt = now;
    }
    const flamesMoving = flamingPlayer !== 0 && !motion.matches;
    let moving = false, chipMoving = false;
    for (const seat of seats) {
      if (!seat.id) continue;
      if (seat.departedAt !== null) {
        const progress = motion.matches ? 1 : Math.min(1, (now - seat.departedAt) / departureDuration);
        if (progress >= 1) {
          clearSeat(seat);
          continue;
        }
        seat.actor.setDeparture(progress);
        seat.actor.placeName(seat.name.object.position);
        seat.name.object.quaternion.copy(camera.quaternion);
        (seat.name.object.material as MeshBasicMaterial).opacity = 1 - MathUtils.smoothstep(progress, .72, 1);
        moving = true;
        continue;
      }
      seat.actor.setIdle(motion.matches ? null : now, seat.id);
      if (seat.sipStartedAt !== null) {
        const progress = motion.matches ? 1 : MathUtils.clamp((now - seat.sipStartedAt) / sipDuration, 0, 1);
        seat.actor.setSip(progress);
        if (progress === 1) seat.sipStartedAt = null;
        else moving = true;
      }
      seat.actor.placeName(seat.name.object.position);
      seat.name.object.quaternion.copy(camera.quaternion);
      if (chipsDirty) {
        const progress = !seat.hasVoted ? 0 : motion.matches ? 1 : Math.min(1, (now - seat.launch) / 620);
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
      if (seat.card.visible) {
        const progress = seat.value === null ? 0 : motion.matches ? 1 : Math.min(1, (now - seat.flip) / 440);
        seat.actor.localToWorld(seat.card.position.set(seatCard.x, 0, seatCard.z));
        seat.card.position.y = feltHeight + cardThickness / 2 + .0006 + Math.sin(progress * Math.PI) * (cardLength / 2 + .012);
        seat.card.rotation.y = seat.actor.rotation.y + Math.PI;
        seat.card.rotation.x = (.5 - progress) * Math.PI;
        moving ||= seat.value !== null && progress < 1;
      }
    }
    updateDepartureCount();
    viewport.dataset.sippingPlayers = seats.filter(seat => seat.sipStartedAt !== null).map(seat => seat.id).join(',');
    if (chipsDirty) {
      for (const chip of chips) {
        if (!chip.object.visible) continue;
        const progress = motion.matches ? 1 : Math.min(1, (now - chip.launch) / 850);
        if (progress < 1) {
          chip.object.position.lerpVectors(chip.start, chip.end, progress);
          chip.object.position.y += Math.sin(progress * Math.PI) * .30;
          chip.object.rotation.set(progress * (Math.PI * 4 + chip.tilt), chip.yaw, 0);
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

    const turning = cameraInput.advanceCamera(now, motion.matches);
    const doorMoving = environment.update(camera, now);
    const spiderMoving = spider.update(now, camera, cameraInput.firstPerson, motion.matches);
    const cleanerVisiting = environment.updateWindowCleaner(now, motion.matches);
    if (seatingChanged) seatFurniture.place(seats.filter(seat => seat.id).map(seat => seat.actor));
    if (seatingChanged || turning || cameraMoved) seatFurniture.updateView(camera, cameraInput.firstPerson);
    seatingChanged = false;
    const scoreboardPageIn = dealer.faceCamera(camera, now, environment.ceiling.visible);
    moving ||= turning || doorMoving || spiderMoving || (cleanerVisiting && !motion.matches);
    resolution.frame(now, moving || cameraMoved || flamesMoving);
    cameraMoved = false;
    renderer.setViewport(0, 0, width, height);
    // Static furniture and small idle gestures can reuse their shadow map.
    if (now - lastShadowUpdate >= (moving ? 90 : 800) || (wasMoving && !moving))
      renderer.shadowMap.needsUpdate = true;
    if (renderer.shadowMap.needsUpdate) lastShadowUpdate = now;
    wasMoving = moving;
    renderer.render(scene, camera);
    if (moving || flamesMoving) invalidate();
    else if (!motion.matches && seats.some(seat => seat.id !== 0))
      idleTimer = window.setTimeout(invalidate, 1000 / 16);
    else if (resolution.needsRestFrame)
      idleTimer = window.setTimeout(invalidate, 360);
    else {
      const nextWake = Math.min(scoreboardPageIn, cleanerVisiting ? Math.max(1, cleanerEndsAt - now) : Infinity,
        flamingPlayer ? Math.max(1, flameEndsAt - now) : Infinity);
      if (Number.isFinite(nextWake)) idleTimer = window.setTimeout(invalidate, Math.ceil(nextWake));
    }
  };


  const fitCanvas = () => {
    const w = viewport.clientWidth, h = viewport.clientHeight;
    if (!w || !h) return;
    if (!resolution.resize(w, h, window.devicePixelRatio || 1)) return;
    width = w; height = h;
    trayHeight = viewport.clientHeight - voteStrip.offsetTop;
    cameraInput.resize(width, height, trayHeight, 12, halfWidth);
    invalidate();
  };
  const resize = new ResizeObserver(fitCanvas);
  resize.observe(viewport);
  window.addEventListener('resize', fitCanvas);
  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    if (inView) invalidate();
  });
  visibility.observe(viewport);
  document.addEventListener('visibilitychange', invalidate);
  const onMotionPreference = () => {
    if (motion.matches) environment.setBackstageOpen(backstageOpen, performance.now(), true);
    invalidate();
  };
  motion.addEventListener('change', onMotionPreference);
  canvas.addEventListener('webglcontextlost', onUnavailable);

  return {
    update(room: RoomState, pending: boolean) {
      commandsPending = pending;
      if (room === lastRoom) return;
      lastRoom = room;
      const results = getDealerResults(room);
      const now = performance.now();
      const layout = pot ??= createPotLayout(room.code);
      localPlayerId = room.playerId;
      if (room.round !== previousRound) {
        previousRound = room.round;
        seats.forEach(seat => { seat.hasVoted = false; });
      }
      const count = Math.min(32, room.players.length);
      viewport.dataset.playerCount = String(count);
      const players = room.players.slice(0, count);
      const activeIds = new Set(players.map(player => player.id));
      const slots = players.map((player, index) => player.seatIndex ?? index);
      const nextWidth = tableHalfWidth(Math.max(-1, ...slots));
      if (nextWidth !== halfWidth) {
        seatingChanged = true;
        halfWidth = nextWidth;
        furniture.setHalfWidth(halfWidth);
        environment.setHalfWidth(halfWidth);
        pendants.fit(halfWidth);
        const shadowWidth = Math.max(6, halfWidth + 1.1);
        key.shadow.camera.left = -shadowWidth;
        key.shadow.camera.right = shadowWidth;
        key.shadow.camera.updateProjectionMatrix();
      }
      cameraInput.resize(width, height, trayHeight, 12, halfWidth, slots.every(slot => slot < 2));
      const departures: string[] = [];
      for (const seat of seats) {
        if (!seat.id || activeIds.has(seat.id)) continue;
        // A new arrival may reclaim a chair before its departure animation has finished.
        if (slots.includes(seat.slot)) {
          if (seat.departedAt === null) departures.push(seat.lastName);
          clearSeat(seat);
          continue;
        }
        if (seat.departedAt !== null) continue;
        departures.push(seat.lastName);
        seat.card.visible = seat.chip.visible = seat.stacks.object.visible = false;
        seat.sipStartedAt = null;
        seat.hasVoted = false;
        seat.value = null;
        if (motion.matches) clearSeat(seat);
        else {
          seat.departedAt = now;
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
        } else if (seat.departedAt !== null) {
          seat.departedAt = null;
          seat.actor.setDeparture(0);
          (seat.name.object.material as MeshBasicMaterial).opacity = 1;
        }
        seat.actor.visible = seat.name.object.visible = true;
        if (seat.slot !== slots[index]) seatingChanged = true;
        seat.slot = slots[index];
        const votePose = layout.vote(seat.slot);
        setLanding(seat.voteLanding, votePose);
        seat.voteYaw = votePose.yaw;
        positionSeat(seat.actor, seat.slot, halfWidth);
        seat.actor.dress(player.appearance ?? defaultPreviewAppearance);
        // The opening room snapshot is a baseline. Subsequent polls can
        // include a player who joined and voted in the same interval.
        const sipRound = player.lastSipRound ?? (player.hasVoted ? room.round : seat.lastSipRound);
        if (!initialSnapshot && sipRound > seat.lastSipRound && !motion.matches) seat.sipStartedAt = now;
        seat.lastSipRound = sipRound;
        if (player.hasVoted && !seat.hasVoted) seat.launch = initialSnapshot ? now - 620 : now;
        const value = room.revealed && player.hasVoted ? player.vote : null;
        const outlier = value !== null && results?.outlierCards.has(value) === true;
        if (value !== null && (value !== seat.value || outlier !== seat.outlier)) {
          seat.drawVote(value, outlier);
          if (value !== seat.value) seat.flip = initialSnapshot ? now - 440 : now;
        }
        seat.id = player.id;
        seat.lastName = player.name;
        seat.hasVoted = seat.card.visible = player.hasVoted;
        seat.stacks.object.visible = seat.chip.visible = true;
        seat.value = value;
        seat.outlier = outlier;
        const own = player.id === room.playerId;
        seat.name.paint(player.name,
          [outlier && 'Outlier', own && 'You', player.id === room.hostId && 'Host',
            value ?? (player.hasVoted ? 'Ready' : 'Thinking')].filter(Boolean).join(' · '),
          outlier ? 'outlier' : own ? 'self' : 'normal');
      });
      updateDepartureCount();
      const ownSeat = seats.find(seat => seat.id === localPlayerId && seat.departedAt === null);
      const ownEye = ownSeat?.actor.getEye() ?? null;
      const peer = count === 2 ? seats.find(seat => seat.id && seat.id !== localPlayerId && seat.departedAt === null) : null;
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
        pendants.setOff(off);
        environment.setSwitchOff(off);
        // The window still admits daylight when the practical lamps are off.
        skyLight.intensity = off ? .25 : .9;
        key.intensity = off ? .25 : 2.05;
        fill.intensity = off ? .14 : 1.15;
        scene.environmentIntensity = off ? .14 : .35;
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
        const target = seats.find(seat => seat.id === flames.playerId && seat.departedAt === null);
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
      }
      syncPlayerView();

      const events = room.chipTosses ?? [];
      const archived = Math.max(0, (room.chipTossCount ?? 0) - events.length);
      const retained = new Set(events.map(event => event.id));
      for (const chip of chips) {
        if (!retained.has(chip.id)) { chip.id = 0; chip.object.visible = false; }
      }
      for (const event of events) {
        const present = chips.find(chip => chip.id === event.id);
        const chip = present ?? chips.find(item => !item.id);
        if (!chip) break;
        if (present) continue;
        const pose = layout.toss(event.id);
        setLanding(chip.end, pose);
        chip.yaw = pose.yaw;
        chip.tilt = pose.tilt;
        chip.id = event.id;
        chip.object.visible = true;
        const source = seats.find(seat => seat.id === event.playerId && seat.departedAt === null);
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
      chipsDirty = true;
      renderer.shadowMap.needsUpdate = true;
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
      cancelAnimationFrame(frame);
      window.clearTimeout(idleTimer);
      resize.disconnect();
      visibility.disconnect();
      window.removeEventListener('resize', fitCanvas);
      document.removeEventListener('visibilitychange', invalidate);
      motion.removeEventListener('change', onMotionPreference);
      canvas.removeEventListener('webglcontextlost', onUnavailable);
      releasePropPointer();
      spider.dispose();
      cameraInput.dispose();
      avatarFlames.dispose();
      seatFurniture.dispose();
      dealer.dispose();
      chipSet.dispose();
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


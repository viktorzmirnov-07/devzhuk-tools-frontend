import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, Fog, Group,
  HemisphereLight, MathUtils, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene,
  SRGBColorSpace, Vector3, WebGLRenderer,
} from 'three';
import type { BufferGeometry, Material, Object3D, Texture } from 'three';
import type { RoomState } from './pokerApi';
import { createPokerConsole, type WorldCommand } from './pokerSceneControls';
import { makePokerAvatar } from './pokerAvatar';
import { makePokerEnvironment } from './pokerEnvironment';
import { createPokerCamera, type PokerCameraState } from './pokerCamera';

const tableTop = 1.35;
const seatColors = [0x61efdc, 0xffa369, 0xa7a1ff, 0xff7fa6, 0xf5d975, 0x76c7ff];
const rim = 0x57d7be;
const softBlack = 0x202c34;

function material(color: number) {
  return new MeshStandardMaterial({ color, roughness: .72 });
}

function mesh(parent: Object3D, geometry: BufferGeometry, surface: Material | Material[],
  x: number, y: number, z: number) {
  const object = new Mesh(geometry, surface);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function oval(parent: Object3D, surface: Material, x: number, z: number, depth: number, y: number) {
  const object = mesh(parent, new CylinderGeometry(1, 1, depth, 96), surface, 0, y, 0);
  object.scale.set(x, 1, z);
}

function makeTable(scene: Scene) {
  const dark = material(softBlack);
  oval(scene, material(0x2b424b), 4.7, 3.25, .04, 0);
  oval(scene, material(0x192d36), 4.65, 3.2, .04, .025);
  oval(scene, dark, 1.2, .8, .12, .13);
  oval(scene, material(0x17252e), .72, .5, .95, .66);
  oval(scene, dark, 3.25, 2.03, .2, 1.21);
  oval(scene, material(rim), 3.26, 2.04, .025, 1.325);
  oval(scene, material(0x245d59), 3.12, 1.90, .04, tableTop);
  oval(scene, material(0x3e9185), 2.95, 1.72, .008, 1.378);
  oval(scene, material(0x245d59), 2.92, 1.69, .012, 1.386);
}

function makeChip(parent: Object3D, color: number) {
  const chip = new Group();
  parent.add(chip);
  mesh(chip, new CylinderGeometry(.135, .135, .045, 18), material(color), 0, 0, 0);
  mesh(chip, new CylinderGeometry(.103, .103, .052, 18), material(0xffeabb), 0, 0, 0);
  mesh(chip, new CylinderGeometry(.077, .077, .056, 18), material(color), 0, 0, 0);
  return chip;
}

function plaque(parent: Object3D, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * 512); canvas.height = Math.round(height * 512);
  const context = canvas.getContext('2d')!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const object = mesh(parent, new PlaneGeometry(width, height), new MeshBasicMaterial({ map: texture, transparent: true }), 0, 0, 0);
  let previous = '';
  return {
    object,
    paint(title: string, subtitle: string, accent = false) {
      const key = JSON.stringify([title, subtitle, accent]);
      if (key === previous) return;
      previous = key;
      const w = canvas.width, h = canvas.height;
      context.clearRect(0, 0, w, h);
      context.beginPath(); context.roundRect(4, 4, w - 8, h - 8, Math.min(24, h * .12));
      context.fillStyle = '#162831'; context.fill();
      context.strokeStyle = accent ? '#87e4cf' : '#3b535c'; context.lineWidth = 4; context.stroke();
      context.fillStyle = '#eff6f8';
      context.textAlign = 'center'; context.textBaseline = 'middle';
      let titleSize = h * .34;
      context.font = `700 ${titleSize}px system-ui`;
      while (context.measureText(title).width > w - 25 && titleSize > h * .26) {
        titleSize--;
        context.font = `700 ${titleSize}px system-ui`;
      }
      let visibleTitle = title;
      while (context.measureText(visibleTitle).width > w - 25 && visibleTitle.length > 2)
        visibleTitle = visibleTitle.slice(0, -2) + '…';
      context.fillText(visibleTitle, w / 2, h * .40);
      context.fillStyle = '#a8c2cb'; context.font = `600 ${h * .16}px system-ui`;
      context.fillText(subtitle, w / 2, h * .76, w - 16);
      texture.needsUpdate = true;
    },
  };
}

function makeSeat(scene: Scene, color: number) {
  const actor = makePokerAvatar(scene, color);

  const face = document.createElement('canvas');
  face.width = 192;
  face.height = 256;
  const ctx = face.getContext('2d');
  if (!ctx) throw new Error('Unable to draw poker cards');
  const texture = new CanvasTexture(face);
  texture.colorSpace = SRGBColorSpace;
  const card = new Group();
  card.rotation.order = 'YXZ';
  scene.add(card);
  const edge = new MeshBasicMaterial({ color: 0xc8aa91 });
  const front = new MeshBasicMaterial({ map: texture });
  const back = new MeshBasicMaterial({ color });
  mesh(card, new BoxGeometry(.42, .55, .032), [edge, edge, edge, edge, front, back], 0, .275, 0);
  mesh(card, new BoxGeometry(.15, .15, .034), new MeshBasicMaterial({ color: 0x213344 }),
    0, .275, -.002).rotation.z = Math.PI / 4;

  const chip = makeChip(scene, color);
  const name = plaque(scene, .94, .37);
  actor.visible = card.visible = chip.visible = name.object.visible = false;
  return {
    actor, chip, card, name, id: 0, angle: 0, lastName: '', departedAt: null as number | null,
    hasVoted: false, value: null as string | null, launch: 0, flip: 0,
    setColor(color: number) {
      actor.setColor(color);
      back.color.setHex(color);
      for (const object of [chip.children[0], chip.children[2]])
        ((object as Mesh).material as MeshStandardMaterial).color.setHex(color);
    },
    drawVote(value: string) {
      ctx.fillStyle = '#fff3d8';
      ctx.fillRect(0, 0, face.width, face.height);
      ctx.strokeStyle = '#d67559';
      ctx.lineWidth = 5;
      ctx.strokeRect(11, 11, face.width - 22, face.height - 22);
      ctx.fillStyle = '#192c38';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 86px system-ui';
      ctx.fillText(value, 96, 131, 152);
      texture.needsUpdate = true;
    },
  };
}

function releaseMeshes(scene: Scene) {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  scene.traverse(object => {
    if (!(object instanceof Mesh)) return;
    geometries.add(object.geometry);
    for (const surface of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(surface);
      if (surface.map) textures.add(surface.map);
    }
  });
  for (const texture of textures) texture.dispose();
  for (const surface of materials) surface.dispose();
  for (const geometry of geometries) geometry.dispose();
}

export function createPokerRoom3D(
  viewport: HTMLElement,
  onUnavailable: () => void,
  onCommand: (action: WorldCommand, value?: string) => void,
  onCameraState?: (state: PokerCameraState) => void,
) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('webgl2', { alpha: false, antialias: true });
  if (!context) throw new Error('WebGL 2 is unavailable');

  const renderer = new WebGLRenderer({ canvas, context });
  renderer.autoClear = false;
  renderer.setClearColor(0x101c24);
  const scene = new Scene();
  scene.background = new Color(0x101c24);
  scene.fog = new Fog(0x101c24, 30, 65);
  const camera = new PerspectiveCamera(36, 1, .1, 100);
  camera.position.set(1.6, 8.05, 10.6);
  viewport.append(canvas);
  scene.add(new HemisphereLight(0xe8f4ff, 0x24373e, 2.1));
  const key = new DirectionalLight(0xf0f6ff, 2.5);
  key.position.set(-4, 8, 3);
  scene.add(key);
  const fill = new DirectionalLight(0x8fc4c6, 1.25);
  fill.position.set(4, 5, -5);
  scene.add(fill);

  makePokerEnvironment(scene);
  makeTable(scene);
  const seats = Array.from({ length: 32 }, (_, index) => makeSeat(scene, seatColors[index % seatColors.length]));
  let seatCapacity = 0;
  const departureDuration = 1600;

  function clearSeat(seat: typeof seats[number]) {
    seat.actor.visible = seat.name.object.visible = seat.card.visible = seat.chip.visible = false;
    seat.actor.resetPose();
    (seat.name.object.material as MeshBasicMaterial).opacity = 1;
    seat.id = 0;
    seat.departedAt = null;
    seat.hasVoted = false;
    seat.value = null;
  }

  function nextSeatAngle() {
    const circle = Math.PI * 2;
    const angles = seats.filter(seat => seat.id !== 0)
      .map(seat => (seat.angle % circle + circle) % circle).sort((a, b) => a - b);
    if (!angles.length) return Math.PI / 2;
    let widest = 0;
    let angle = 0;
    for (let index = 0; index < angles.length; index++) {
      const next = index + 1 < angles.length ? angles[index + 1] : angles[0] + circle;
      if (next - angles[index] > widest) {
        widest = next - angles[index];
        angle = (angles[index] + widest / 2) % circle;
      }
    }
    return angle;
  }

  function vacantSeat() {
    const vacant = seats.find(seat => seat.id === 0);
    if (vacant) return vacant;
    // Retain departures separately when a full room admits a replacement mid-animation.
    if (seats.length < 64) {
      const seat = makeSeat(scene, seatColors[0]);
      seats.push(seat);
      return seat;
    }
    const oldest = seats.filter(seat => seat.departedAt !== null)
      .sort((a, b) => a.departedAt! - b.departedAt!)[0];
    if (oldest) clearSeat(oldest);
    return oldest;
  }

  function updateDepartureCount() {
    viewport.dataset.leavingPlayerCount = String(seats.filter(seat => seat.departedAt !== null).length);
  }
  for (const x of [-4.1, 4.1]) {
    mesh(scene, new CylinderGeometry(.18, .24, .075, 24), material(softBlack), x, .06, -1.3);
    mesh(scene, new CylinderGeometry(.035, .035, 1.7, 12), material(0x536b76), x, .9, -1.3);
    mesh(scene, new CylinderGeometry(.07, .07, .65, 24),
      new MeshStandardMaterial({ color: 0xd9fff4, emissive: 0x8bd7c5, emissiveIntensity: .4, roughness: .3 }), x, 1.88, -1.3);
  }

  // Individual history is bounded. Older tokens collect into the permanent bank at the rail.
  const chips = Array.from({ length: 96 }, () => {
    const object = makeChip(scene, seatColors[0]);
    object.visible = false;
    return { object, id: 0, start: new Vector3(), end: new Vector3(), launch: 0 };
  });
  const bank = Array.from({ length: 32 }, (_, index) => {
    const object = makeChip(scene, seatColors[index % seatColors.length]);
    object.position.set(2.38 + Math.floor(index / 8) * .23, 1.43 + index % 8 * .052, -.3);
    object.visible = false;
    return object;
  });
  const bankLabel = plaque(scene, 1.0, .34);
  bankLabel.object.visible = false;
  bankLabel.object.position.set(2.55, 2.05, -.3);
  let highestChip = 0;
  let initialSnapshot = true;
  let frame = 0;
  let stopped = false;
  let previousRound = 0;
  let width = 800, height = 650;
  let localPlayerId = 0;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const center = new Vector3();
  const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
  const console = createPokerConsole(viewport, onCommand, invalidate);
  const cameraInput = createPokerCamera(camera, canvas, viewport, invalidate, onCameraState);

  function syncPlayerView() {
    for (const seat of seats) {
      const visible = seat.id !== 0 && (!cameraInput.firstPerson || seat.id !== localPlayerId);
      seat.actor.visible = seat.name.object.visible = visible;
    }
  }

  function draw(now: number) {
    frame = 0;
    let moving = false;
    for (const seat of seats) {
      if (!seat.id) continue;
      if (seat.departedAt !== null) {
        const progress = motion.matches ? 1 : Math.min(1, (now - seat.departedAt) / departureDuration);
        if (progress >= 1) {
          clearSeat(seat);
          continue;
        }
        seat.actor.setDeparture(progress);
        seat.actor.body.localToWorld(seat.name.object.position.set(0, 2.03, 0));
        seat.name.object.quaternion.copy(camera.quaternion);
        (seat.name.object.material as MeshBasicMaterial).opacity = 1 - MathUtils.smoothstep(progress, .72, 1);
        moving = true;
        continue;
      }
      const { x, z } = seat.actor.position;
      seat.actor.body.localToWorld(seat.name.object.position.set(0, 2.03, 0));
      seat.name.object.quaternion.copy(camera.quaternion);
      if (seat.chip.visible) {
        const progress = motion.matches ? 1 : Math.min(1, (now - seat.launch) / 620);
        const travel = MathUtils.lerp(.77, .49, progress);
        seat.chip.position.set(x * travel, 1.425 + Math.sin(progress * Math.PI) * .93, z * travel);
        seat.chip.rotation.x = progress * Math.PI * 2;
        moving ||= progress < 1;
      }
      if (seat.card.visible) {
        const progress = seat.value === null ? 0 : motion.matches ? 1 : Math.min(1, (now - seat.flip) / 440);
        seat.card.position.set(x * .68, 1.426, z * .68);
        seat.card.rotation.y = Math.atan2(camera.position.x - seat.card.position.x, camera.position.z - seat.card.position.z);
        seat.card.rotation.x = (1 - progress) * Math.PI / 2;
        moving ||= seat.value !== null && progress < 1;
      }
    }
    updateDepartureCount();
    for (const chip of chips) {
      if (!chip.object.visible) continue;
      const progress = motion.matches ? 1 : Math.min(1, (now - chip.launch) / 850);
      chip.object.position.lerpVectors(chip.start, chip.end, progress);
      chip.object.position.y += Math.sin(progress * Math.PI) * 1.45;
      chip.object.rotation.set(progress * Math.PI * 4, chip.id * 2.39996, 0);
      moving ||= progress < 1;
    }
    bankLabel.object.quaternion.copy(camera.quaternion);

    renderer.setViewport(0, 0, width, height);
    renderer.clear();
    // The foreground hand shows the personal vote without a standing card obscuring the seated view.
    const ownCard = cameraInput.firstPerson ? seats.find(seat => seat.id === localPlayerId)?.card : undefined;
    const ownCardVisible = ownCard?.visible ?? false;
    if (ownCard) ownCard.visible = false;
    renderer.render(scene, camera);
    if (ownCard) ownCard.visible = ownCardVisible;
    console.render(renderer);
    if (moving) invalidate();
  }

  function invalidate() {
    if (!frame && !stopped) frame = requestAnimationFrame(draw);
  }

  const resize = new ResizeObserver(() => {
    width = viewport.clientWidth;
    height = viewport.clientHeight;
    if (!width || !height) return;
    renderer.setDrawingBufferSize(width, height, Math.min(devicePixelRatio, 1.5));
    cameraInput.resize(width, height);
    console.resize(width, height);
    invalidate();
  });
  resize.observe(viewport);
  motion.addEventListener('change', invalidate);
  canvas.addEventListener('webglcontextlost', onUnavailable);

  return {
    update(room: RoomState, pending: boolean) {
      const now = performance.now();
      localPlayerId = room.playerId;
      if (room.round !== previousRound) {
        previousRound = room.round;
        seats.forEach(seat => { seat.hasVoted = false; });
      }
      const count = Math.min(32, room.players.length);
      viewport.dataset.playerCount = String(count);
      const activeIds = new Set(room.players.slice(0, count).map(player => player.id));
      const departures: string[] = [];
      for (const seat of seats) {
        if (!seat.id || activeIds.has(seat.id) || seat.departedAt !== null) continue;
        departures.push(seat.lastName);
        seat.card.visible = seat.chip.visible = false;
        seat.hasVoted = false;
        seat.value = null;
        if (motion.matches) clearSeat(seat);
        else {
          seat.departedAt = now;
          seat.name.paint(seat.lastName, 'LEFT THE ROOM');
        }
      }
      // Keep existing positions and scales on departure; fill an empty gap for new arrivals.
      seatCapacity = Math.max(seatCapacity, count);
      const seatWidth = seatCapacity > 12 ? Math.max(.55, 12 / seatCapacity) : 1;
      room.players.slice(0, count).forEach((player, index) => {
        let seat = seats.find(seat => seat.id === player.id);
        if (!seat) {
          seat = vacantSeat();
          if (!seat) return;
          seat.angle = initialSnapshot ? Math.PI / 2 + index * 2 * Math.PI / count : nextSeatAngle();
          seat.actor.position.set(Math.cos(seat.angle) * 3.85, .07, Math.sin(seat.angle) * 2.66);
          seat.actor.resetPose();
          seat.setColor(seatColors[(player.id - 1) % seatColors.length]);
          seat.id = player.id;
        } else if (seat.departedAt !== null) {
          seat.departedAt = null;
          seat.actor.resetPose();
          (seat.name.object.material as MeshBasicMaterial).opacity = 1;
        }
        seat.actor.visible = seat.name.object.visible = true;
        seat.actor.scale.set(seatWidth, 1, seatWidth);
        seat.card.scale.setScalar(Math.max(.7, seatWidth));
        seat.name.object.scale.setScalar(Math.max(.7, seatWidth));
        center.set(0, seat.actor.position.y, 0);
        seat.actor.lookAt(center);
        if (player.hasVoted && (!seat.hasVoted || seat.id !== player.id)) seat.launch = now;
        const value = room.revealed ? player.vote : null;
        if (value !== null && (value !== seat.value || seat.id !== player.id)) {
          seat.drawVote(value);
          seat.flip = now;
        }
        seat.id = player.id;
        seat.lastName = player.name;
        seat.actor.setMood(player.hasVoted ? room.revealed ? 'revealed' : 'ready' : 'thinking');
        seat.hasVoted = seat.card.visible = seat.chip.visible = player.hasVoted;
        seat.value = value;
        seat.name.paint(player.name + (player.id === room.playerId ? ' · YOU' : ''),
          (player.id === room.hostId ? 'HOST · ' : '') + (value ?? (player.hasVoted ? 'READY' : 'THINKING')),
          player.id === room.playerId);
      });
      updateDepartureCount();
      const ownSeat = seats.find(seat => seat.id === localPlayerId && seat.departedAt === null);
      const ownEye = ownSeat ? ownSeat.actor.body.localToWorld(new Vector3(0, 1.52, .36)) : null;
      cameraInput.setSeat(ownEye);
      syncPlayerView();

      const events = room.chipTosses ?? [];
      const retained = new Set(events.map(event => event.id));
      for (const chip of chips) {
        if (!retained.has(chip.id)) { chip.id = 0; chip.object.visible = false; }
      }
      for (const event of events) {
        if (chips.some(chip => chip.id === event.id)) continue;
        const chip = chips.find(item => !item.id);
        if (!chip) break;
        chip.id = event.id;
        chip.object.visible = true;
        const angle = event.id * 2.399963;
        const radius = 1.0 + ((event.id * 31) % 43) / 43 * 1.45;
        chip.end.set(Math.cos(angle) * radius, 1.43 + Math.floor(((event.id * 17) % 13) / 7) * .04,
          Math.sin(angle) * radius * .53);
        const source = seats.find(seat => seat.id === event.playerId && seat.departedAt === null);
        chip.start.copy(source ? source.actor.position : new Vector3(Math.cos(event.playerId) * 3.6, 1.6, Math.sin(event.playerId) * 2.5));
        chip.start.y = 1.6;
        chip.launch = initialSnapshot || event.id <= highestChip ? now - 1000 : now;
        const color = seatColors[(event.playerId - 1) % seatColors.length];
        [chip.object.children[0], chip.object.children[2]].forEach(object => {
          ((object as Mesh).material as MeshStandardMaterial).color.setHex(color);
        });
      }
      const archived = Math.max(0, (room.chipTossCount ?? 0) - events.length);
      const bankSize = archived ? Math.min(32, Math.max(1, Math.ceil(Math.log2(archived + 1) * 4))) : 0;
      bank.forEach((chip, index) => { chip.visible = index < bankSize; });
      bankLabel.object.visible = archived > 0;
      bankLabel.paint(format.format(archived), 'IN THE BANK');
      highestChip = Math.max(highestChip, room.chipTossCount ?? 0);
      initialSnapshot = false;
      console.update(room, pending);
      if (departures.length) console.announceDeparture(departures);
      invalidate();
    },
    setFirstPerson(value: boolean) {
      cameraInput.setFirstPerson(value);
      syncPlayerView();
      invalidate();
    },
    zoomBy(factor: number) { cameraInput.zoomBy(factor); },
    resetView() { cameraInput.resetView(); },
    dispose() {
      stopped = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      motion.removeEventListener('change', invalidate);
      canvas.removeEventListener('webglcontextlost', onUnavailable);
      cameraInput.dispose();
      console.dispose();
      releaseMeshes(scene);
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      delete viewport.dataset.chipCount;
      delete viewport.dataset.playerCount;
      delete viewport.dataset.leavingPlayerCount;
    },
  };
}


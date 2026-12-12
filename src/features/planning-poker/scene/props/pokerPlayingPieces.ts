import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, DynamicDrawUsage, InstancedMesh, MathUtils,
  Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace,
} from 'three';
import type { Scene, Texture } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// World units are metres. The same chip geometry and spacing serve every seat and the pot.
export const chipDiameter = .052;
export const chipThickness = .004;
export const chipPitch = chipDiameter + .007;
const chipRadius = chipDiameter / 2;
const chipPrintHeight = 512, rimStart = 144, rimBand = 16;
const personalPiles = [
  { count: 20, x: 0, z: 0, yaw: .45 },
  { count: 14, x: -chipPitch, z: -chipRadius, yaw: -.7 },
  { count: 9, x: chipPitch, z: -chipRadius, yaw: 1.3 },
];
export const personalPileTop = personalPiles[0].count * chipThickness;
export const cardWidth = .076;
export const cardLength = .106;
export const cardThickness = .0007;

export const recentChipLimit = 96; // The server retains this many individual tosses.
export const archivedChipLimit = 28;
export type PotChipPose = { x: number; y: number; z: number; yaw: number; tilt: number };
const footprint = chipDiameter + .0008;

// Solve the pile once, in toss order. Polls and late joiners reconstruct the same resting
// poses directly from the room code and event IDs, without simulating a physics world.
export const createPotLayout = (roomCode: string) => {
  let seed = 2166136261;
  for (const char of roomCode) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const turn = () => random() * Math.PI * 2;
  const onFelt = (x: number, z: number): PotChipPose => {
    return { x, z, y: chipThickness / 2, yaw: turn(), tilt: 0 };
  };
  const distanceSq = (a: PotChipPose, b: PotChipPose) => { return (a.x - b.x) ** 2 + (a.z - b.z) ** 2; };
  const dart = (rx: number, rz: number) => {
    const angle = turn(), radius = Math.sqrt(random());
    return onFelt(Math.cos(angle) * radius * rx, -.012 + Math.sin(angle) * radius * rz);
  };
  const votes = [onFelt(-.030, .048 + random() * .008), onFelt(.030, .046 + random() * .008)];
  const tosses = [onFelt((random() - .5) * .012, -.014)];
  const count = recentChipLimit + archivedChipLimit, footprintSq = footprint ** 2;
  const settle = (candidate: PotChipPose, canLean: boolean) => {
    if (votes.some(vote => distanceSq(vote, candidate) < footprintSq)) return false;
    let contacts = 0, topY = 0, gapSq = Infinity, nearest: PotChipPose | undefined;
    for (const chip of tosses) {
      const gap = distanceSq(chip, candidate);
      if (gap >= footprintSq) continue;
      if (chip.tilt) return false;
      contacts++;
      if (chip.y > topY || (chip.y === topY && gap < gapSq)) {
        topY = chip.y; gapSq = gap; nearest = chip;
      }
    }
    if (!nearest) return true;
    // A rim chip wedges between a single grounded chip and the felt. Its sloping
    // underside touches both, and its footprint stays clear of later throws.
    if (canLean && contacts === 1 && nearest !== tosses[0] && topY === chipThickness / 2 &&
        gapSq > (chipRadius * 1.25) ** 2 && gapSq < (chipRadius * 1.75) ** 2) {
      candidate.yaw = Math.atan2(candidate.x - nearest.x, candidate.z - nearest.z);
      candidate.tilt = Math.atan(chipThickness / Math.sqrt(gapSq));
      candidate.y = chipRadius * Math.sin(candidate.tilt) + chipThickness / 2 * Math.cos(candidate.tilt);
      return true;
    }
    // A flat chip needs its centre of mass over a supporting chip.
    if (gapSq > (chipRadius * .96) ** 2) return false;
    candidate.y = topY + chipThickness;
    return true;
  };
  while (tosses.length < count) {
    let best: PotChipPose | undefined;
    let bestCost = Infinity;
    const consider = (candidate: PotChipPose, canLean: boolean) => {
      if (!settle(candidate, canLean)) return;
      const cost = candidate.tilt ? -1 : candidate.y / chipThickness + Math.hypot(candidate.x, candidate.z) * 16 + random() * 1.4;
      if (cost < bestCost) { bestCost = cost; best = candidate; }
    };
    for (let attempt = 0; attempt < 36; attempt++) {
      if (attempt % 2 === 0) {
        consider(dart(.16, .115), tosses.length % 5 === 2 && tosses.length < 16);
      } else {
        const support = tosses[Math.floor(random() * tosses.length)];
        const angle = turn(), shift = chipRadius * (.22 + random() * .69);
        const x = support.x + Math.cos(angle) * shift, z = support.z + Math.sin(angle) * shift;
        if ((x / .162) ** 2 + ((z + .012) / .118) ** 2 < 1) consider(onFelt(x, z), false);
      }
    }
    if (!best) {
      // At least the highest flat disc is available, but use the lowest valid spot.
      for (const chip of tosses) consider(onFelt(chip.x, chip.z), false);
    }
    tosses.push(best!);
  }

  // Votes can disappear together on a new round or individually on departure. Give
  // them independent resting spots nestled along the irregular outline of the pot.
  const occupied = [...tosses, ...votes];
  while (votes.length < 32) {
    let best: PotChipPose | undefined;
    let bestCost = Infinity;
    for (let attempt = 0; attempt < 96; attempt++) {
      const candidate = dart(.36, .188);
      if (occupied.some(chip => distanceSq(chip, candidate) < footprintSq)) continue;
      const cost = Math.hypot(candidate.x * .72, candidate.z) + random() * .065;
      if (cost < bestCost) { bestCost = cost; best = candidate; }
    }
    if (!best) {
      // Two spare strips, beyond the dart envelope, also fit a full 32-seat room.
      const slot = votes.length;
      best = onFelt((slot % 2 ? -1 : 1) * (.42 + Math.floor(slot / 16) * .057), ((slot >> 1) % 8 - 3.5) * .057);
    }
    votes.push(best);
    occupied.push(best);
  }
  return {
    toss(id: number) { return tosses[(id - 1) % count]; },
    vote(slot: number) { return votes[slot]; },
  };
};

// A pile needs only its outside and its top. Each band on the rim has the
// same height and edge spots as a loose chip, even at the closest camera zoom.
const chipCylinder = (count: number) => {
  const cylinder = new CylinderGeometry(chipRadius, chipRadius, count * chipThickness, 32);
  const uv = cylinder.getAttribute('uv');
  const index = cylinder.getIndex()!;
  for (const group of cylinder.groups) {
    const vertices = new Set<number>();
    for (let i = group.start; i < group.start + group.count; i++) vertices.add(index.getX(i));
    for (const i of vertices) {
      const v = uv.getY(i);
      const row = group.materialIndex === 0 ? rimStart + (1 - v) * count * rimBand : (1 - v) * 128;
      uv.setY(i, 1 - row / chipPrintHeight);
    }
  }
  cylinder.clearGroups();
  return cylinder;
};

export const createTableChips = (scene: Scene, colors: readonly number[]) => {
  const disc = chipCylinder(1);
  const piles = personalPiles.map(({ count, x, z, yaw }) =>
    chipCylinder(count).rotateY(yaw).translate(x, count * chipThickness / 2, z));
  const stacks = mergeGeometries(piles)!;
  for (const pile of piles) pile.dispose();
  const batches = new Map<number, InstancedMesh>();
  for (const color of colors) {
    const canvas = document.createElement('canvas');
    canvas.width = 128; canvas.height = chipPrintHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = new Color(color).getStyle(); ctx.fillRect(0, 0, 128, chipPrintHeight);
    const cream = '#f4e7c9';
    ctx.fillStyle = cream;
    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3;
      ctx.beginPath(); ctx.arc(64, 64, 67, angle - .17, angle + .17);
      ctx.arc(64, 64, 48, angle + .17, angle - .17, true); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = cream; ctx.lineWidth = 2;
    for (const radius of [36, 41]) { ctx.beginPath(); ctx.arc(64, 64, radius, 0, 2 * Math.PI); ctx.stroke(); }
    ctx.save(); ctx.translate(64, 64); ctx.rotate(Math.PI / 4); ctx.fillRect(-7, -7, 14, 14); ctx.restore();
    for (let layer = 0; layer < personalPiles[0].count; layer++) {
      const row = rimStart + layer * rimBand;
      const offset = (layer * 13 + 4) % (128 / 6);
      ctx.fillStyle = cream;
      for (let i = -1; i < 6; i++) ctx.fillRect(i * 128 / 6 + offset, row, 7, rimBand);
      ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(0, row, 128, 1);
      ctx.fillStyle = 'rgba(28,22,24,.40)'; ctx.fillRect(0, row + rimBand - 2, 128, 2);
    }
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace; map.anisotropy = 4;
    const batch = new InstancedMesh(disc, new MeshStandardMaterial({ map, roughness: .7 }), 160);
    batch.name = 'Poker chips'; batch.count = 0; batch.frustumCulled = false;
    batch.instanceMatrix.setUsage(DynamicDrawUsage);
    batch.receiveShadow = true;
    batches.set(color, batch);
    scene.add(batch);
  }
  const chips: (Object3D & { color: number })[] = [];
  const materialFor = (color: number) => { return batches.get(color)!.material; };
  return {
    makeStacks(color: number) {
      const object = new Mesh(stacks, materialFor(color));
      object.name = 'Personal chip stacks';
      object.castShadow = object.receiveShadow = true;
      return { object, setColor(value: number) { object.material = materialFor(value); } };
    },
    make(color: number) {
      const chip = Object.assign(new Object3D(), { color });
      chip.visible = false;
      chips.push(chip);
      return chip;
    },
    update() {
      for (const batch of batches.values()) batch.count = 0;
      for (const chip of chips) {
        if (!chip.visible) continue;
        const batch = batches.get(chip.color)!;
        chip.updateMatrix();
        batch.setMatrixAt(batch.count++, chip.matrix);
      }
      for (const batch of batches.values()) {
        if (!batch.count) continue;
        batch.instanceMatrix.clearUpdateRanges();
        batch.instanceMatrix.addUpdateRange(0, 16 * batch.count);
        batch.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() { for (const batch of batches.values()) batch.dispose(); },
  };
};

// Lazily print one of each revealed value, shared by every player with that vote.
const printVote = (value: string, outlier: boolean) => {
  const canvas = document.createElement('canvas');
  canvas.width = 192; canvas.height = 268;
  const ctx = canvas.getContext('2d')!;
  ctx.font = 'bold 160px "Arial Narrow", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace; map.anisotropy = 8;
  ctx.fillStyle = outlier ? '#f4be68' : '#fbf4e4';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = outlier ? '#382615' : '#b6a075';
  ctx.lineWidth = outlier ? 5 : 2;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
  if (outlier) {
    ctx.lineWidth = 1;
    ctx.strokeRect(8.5, 8.5, canvas.width - 17, canvas.height - 17);
  }
  const ink = ctx.measureText(value);
  const width = Math.max(1, ink.actualBoundingBoxLeft + ink.actualBoundingBoxRight);
  const height = Math.max(1, ink.actualBoundingBoxAscent + ink.actualBoundingBoxDescent);
  const fitWidth = (canvas.width - 20) / width;
  // Keep multi-digit values tall and even the longest custom label at least a quarter-card high.
  const inkHeight = MathUtils.clamp(height * fitWidth / .55, canvas.height / 4, canvas.height - 24);
  const scaleY = inkHeight / height;
  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(Math.min(fitWidth, scaleY), scaleY);
  ctx.fillStyle = outlier ? '#382615' : '#193e37';
  ctx.fillText(value, (ink.actualBoundingBoxLeft - ink.actualBoundingBoxRight) / 2,
    (ink.actualBoundingBoxAscent - ink.actualBoundingBoxDescent) / 2);
  ctx.restore();
  return new MeshStandardMaterial({ map, roughness: .88 });
};

// Two draws for the whole face-down deck. Only the changing transforms are
// uploaded while flipping, and no card has a printed value before reveal.
export const createVoteCards = (scene: Scene, backPrint: Texture) => {
  const body = new BoxGeometry(cardWidth, cardLength, cardThickness);
  const [front, back] = body.groups.slice(-2);
  body.clearGroups();
  body.addGroup(0, front.start, 0);
  body.addGroup(back.start, back.count, 1);
  const stock = new InstancedMesh(body, [
    new MeshStandardMaterial({ color: '#e1d6c3', roughness: .9 }),
    new MeshStandardMaterial({ map: backPrint, roughness: .88 }),
  ], 32);
  stock.name = 'Vote card backs';
  stock.instanceMatrix.setUsage(DynamicDrawUsage);
  stock.receiveShadow = true;
  stock.frustumCulled = false;
  stock.count = 0;
  scene.add(stock);
  const face = new PlaneGeometry(cardWidth, cardLength).translate(0, 0, cardThickness / 2);
  const prints = new Map<string, InstancedMesh>();
  const cards: (Object3D & { print?: InstancedMesh })[] = [];
  const add = (batch: InstancedMesh, card: Object3D) => batch.setMatrixAt(batch.count++, card.matrix);
  const upload = (batch: InstancedMesh) => {
    batch.visible = batch.count > 0;
    if (!batch.visible) return;
    batch.instanceMatrix.clearUpdateRanges();
    batch.instanceMatrix.addUpdateRange(0, batch.count * 16);
    batch.instanceMatrix.needsUpdate = true;
  };
  return {
    make() {
      const card: typeof cards[number] = new Object3D();
      card.rotation.order = 'YXZ';
      card.visible = false;
      cards.push(card);
      return card;
    },
    print(card: typeof cards[number], value: string | null, outlier: boolean) {
      if (value === null) { card.print = undefined; return; }
      const key = (outlier ? '1' : '0') + value;
      let print = prints.get(key);
      if (!print) {
        print = new InstancedMesh(face, printVote(value, outlier), 32);
        print.name = 'Revealed vote';
        print.instanceMatrix.setUsage(DynamicDrawUsage);
        print.frustumCulled = false;
        print.receiveShadow = true;
        prints.set(key, print);
        scene.add(print);
      }
      card.print = print;
    },
    update() {
      stock.count = 0;
      for (const print of prints.values()) print.count = 0;
      for (const card of cards) {
        if (!card.visible) continue;
        card.updateMatrix();
        add(stock, card);
        if (card.print) add(card.print, card);
      }
      upload(stock);
      for (const print of prints.values()) upload(print);
    },
    dispose() {
      // Geometry, maps and materials belong to the scene and releaseMeshes.
      stock.dispose();
      for (const print of prints.values()) print.dispose();
    },
  };
};

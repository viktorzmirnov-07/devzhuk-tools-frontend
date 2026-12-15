import {
  BoxGeometry, BufferAttribute, CanvasTexture, CircleGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  NoBlending, Object3D, PlaneGeometry, RepeatWrapping, Shape, ShapeGeometry, SRGBColorSpace, TextureLoader, Vector3,
} from 'three';
import type { BufferGeometry, Material, Scene } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeCushion, mapFurnitureGrain, pokerSurface } from '../materials/pokerMaterials';
import { cardLength, cardWidth } from '../props/pokerPlayingPieces';
import walnutUrl from '../../assets/textures/pokerPreviewWalnut.webp';

export const floorHeight = -.07;
export const deskHeight = .75;
export const feltHeight = floorHeight + deskHeight;
export const drinkPlace = { x: -.25, z: .40, radius: .05, coasterHeight: .004 };
export const drawPile = { x: -.39, z: -.52 };
export const seatCard = { x: .17, z: .52 };
export const tableHalfDepth = .72;
const railPitch = .72;
const cornerClearance = .40;
export const baseTableHalfWidth = railPitch + cornerClearance;
const seatSetback = .18;
export const dealerZ = -tableHalfDepth - seatSetback;

const rectangle = (x: number, y: number, r: number) => {
  const shape = new Shape();
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y);
  shape.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x, y - r);
  shape.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-x + r, y);
  shape.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-x, -y + r);
  shape.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return shape;
};

// A faded pot oval with stepped wings and a brighter betting line, all printed
// in one pass. Keep the centre motif the same size as table leaves are added.
const feltPrint = (halfWidth: number) => {
  const line = rectangle(halfWidth - .24, tableHalfDepth - .24, .10);
  line.holes.push(rectangle(halfWidth - .246, tableHalfDepth - .246, .094));
  const oval = new Shape();
  oval.absellipse(0, 0, .54, .242, 0, 2 * Math.PI, false, 0);
  const centre = new Shape();
  centre.absellipse(0, 0, .534, .236, 0, 2 * Math.PI, true, 0);
  oval.holes.push(centre);
  const shapes = [line, oval];
  for (const sign of [-1, 1]) for (const step of [-1, 0, 1]) {
    const wing = new Shape();
    const z = step * .021, length = step === 0 ? .678 : .627;
    wing.moveTo(sign * .555, z - .005);
    wing.lineTo(sign * length, z - .003);
    wing.lineTo(sign * length, z + .003);
    wing.lineTo(sign * .555, z + .005);
    shapes.push(wing);
  }
  const print = new ShapeGeometry(shapes, 18);
  const { position } = print.attributes;
  const tint = new BufferAttribute(new Float32Array(position.count * 3), 3);
  for (let i = 0; i < position.count; i++) {
    const inner = Math.abs(position.getX(i)) < .70 && Math.abs(position.getY(i)) < .26;
    if (inner) tint.setXYZ(i, .38, .52, .45);
    else tint.setXYZ(i, 1, 1, 1);
  }
  print.setAttribute('color', tint);
  return print.rotateX(-Math.PI / 2);
};

// Each extra leaf adds a pair of places on each long side. The far centre
// always belongs to the dealer, opposite the player in the third seat.
export const tableHalfWidth = (lastOccupiedSlot: number) => {
  const extensions = Math.max(0, Math.ceil((lastOccupiedSlot - 6) / 4));
  return baseTableHalfWidth + extensions * railPitch;
};

export const positionSeat = (actor: Object3D, slot: number, halfWidth: number) => {
  if (slot < 2) {
    const side = slot === 0 ? -1 : 1;
    actor.position.set(side * (halfWidth + seatSetback), floorHeight, 0);
    actor.rotation.y = -side * Math.PI / 2;
  } else {
    const offset = slot - 3;
    const far = slot > 2 && offset % 4 < 2;
    const lane = slot === 2 ? 0 : 1 + Math.floor(offset / 4);
    const side = slot % 2 === 0 ? 1 : -1;
    actor.position.set(side * lane * railPitch, floorHeight, (far ? -1 : 1) * (tableHalfDepth + seatSetback));
    actor.rotation.y = far ? 0 : Math.PI;
  }
};

export const makePokerFurniture = (scene: Scene, ready: () => void) => {
  const woodMap = new TextureLoader().load(walnutUrl, ready);
  woodMap.colorSpace = SRGBColorSpace;
  woodMap.wrapS = woodMap.wrapT = RepeatWrapping;
  woodMap.anisotropy = 8;
  const walnut = new MeshStandardMaterial({ color: '#f3dfc5', map: woodMap, roughness: .36, bumpMap: woodMap, bumpScale: .0023 });
  const brass = new MeshStandardMaterial({ color: '#dfb36a', metalness: .66, roughness: .33 });
  const espresso = new MeshStandardMaterial({ color: '#30201a', roughness: .56 });
  const felt = pokerSurface('felt', 0x1d6245, 2.45, ready);
  const upholstery = pokerSurface('leather', 0x7d382b, 4.6, ready);
  const seam = new MeshStandardMaterial({ color: '#48231b', roughness: .64 });
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const falloff = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  // Contact should only darken the parquet, even with the pendant lights off.
  falloff.addColorStop(0, 'rgba(0,0,0,.62)');
  falloff.addColorStop(.42, 'rgba(0,0,0,.34)');
  falloff.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = falloff;
  ctx.fillRect(0, 0, 64, 64);
  const contact = new MeshBasicMaterial({ map: new CanvasTexture(canvas), transparent: true, depthWrite: false });

  // Merge stationary parts once per material. Every chair shares the same
  // mesh buffers, including its joinery and brass foot caps.
  const batches = new Map<Material, BufferGeometry[]>();
  const piece = (geometry: BufferGeometry, surface: Material, x: number, y: number, z: number) => {
    geometry.translate(x, y, z);
    const batch = batches.get(surface);
    if (batch) batch.push(geometry);
    else batches.set(surface, [geometry]);
  };
  const flush = (target: Group) => {
    for (const [surface, pieces] of batches) {
      const geometry = mergeGeometries(pieces)!;
      const mesh = new Mesh(geometry, surface);
      mesh.castShadow = mesh.receiveShadow = surface !== contact;
      target.add(mesh);
      for (const part of pieces) part.dispose();
    }
    batches.clear();
  };
  const block = (surface: Material, x: number, y: number, z: number, w: number, h: number, d: number, bevel = .009) => {
    // Thin trim, pack edges and extension seams cannot resolve a rounded bevel.
    const shape = bevel <= .003 || Math.min(w, h, d) < .02
      ? new BoxGeometry(w, h, d).toNonIndexed() : new RoundedBoxGeometry(w, h, d, 1, bevel);
    if (surface === walnut) mapFurnitureGrain(shape, w >= h && w >= d ? 'x' : h >= d ? 'y' : 'z', x + y + z);
    piece(shape, surface, x, y, z);
  };
  const footShadow = (x: number, z: number, w: number, d: number) => {
    piece(new PlaneGeometry(w, d).rotateX(-Math.PI / 2), contact, x, .002, z);
  };
  const strut = (surface: Material, a: Vector3, b: Vector3, width: number, depth: number) => {
    const axis = b.clone().sub(a);
    // A turned octagonal post has flat joints, so the brass foot meets the walnut
    // shaft with no rounded gap. The broad faces align with the seat axes.
    const diameter = 2 * Math.cos(Math.PI / 8);
    const shape = new CylinderGeometry(1, 1, axis.length(), 8, 1, false, Math.PI / 8)
      .scale(width / diameter, 1, depth / diameter).toNonIndexed();
    if (surface === walnut) mapFurnitureGrain(shape, 'y', a.x + a.z);
    const aim = new Object3D();
    aim.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), axis.normalize());
    shape.applyQuaternion(aim.quaternion);
    piece(shape, surface, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  };
  const slab = (surface: Material, halfWidth: number, inset: number, top: number, thickness: number, bevel: number) => {
    const profile = rectangle(halfWidth - inset, tableHalfDepth - inset, Math.max(.045, .15 - inset));
    const shape = new ExtrudeGeometry(profile, {
      depth: thickness, bevelEnabled: bevel > 0, bevelSegments: 1,
      bevelSize: bevel, bevelThickness: bevel, curveSegments: 5, steps: 1,
    });
    shape.rotateX(-Math.PI / 2);
    if (surface === walnut) mapFurnitureGrain(shape, 'x');
    piece(shape, surface, 0, top - thickness - bevel, 0);
  };

  const table = new Group();
  table.name = 'Walnut card table';
  table.position.y = floorHeight;
  scene.add(table);
  const frame = new Group();
  table.add(frame);
  const ink = new MeshStandardMaterial({ color: '#c4b585', map: felt.map, vertexColors: true, roughness: .94,
    polygonOffset: true, polygonOffsetFactor: -1 });
  let currentWidth = 0;
  const trestle = (x: number) => {
    footShadow(x, 0, .56, 1.14);
    block(walnut, x, .047, 0, .115, .077, .82, .019);
    for (const side of [-1, 1]) {
      footShadow(x, side * .33, .23, .27);
      block(brass, x, .008, side * .33, .099, .016, .12);
      strut(walnut, new Vector3(x, .075, side * .31), new Vector3(x, .66, side * .105), .090, .080);
    }
    block(walnut, x, .658, 0, .12, .065, .84);
  };
  const setHalfWidth = (halfWidth: number) => {
    if (halfWidth === currentWidth) return;
    currentWidth = halfWidth;
    for (const child of frame.children) (child as Mesh).geometry.dispose();
    frame.clear();
    // Additional bays extend the playing surface while retaining the rail width, grain and chair scale.
    // Put the supports between adjacent chairs; leave clear recesses at both heads.
    footShadow(0, 0, (halfWidth + .55) * 2, 2.45);
    const leg = halfWidth - cornerClearance - railPitch / 2;
    const bays = Math.ceil(leg * 2 / (railPitch * 3));
    for (let i = 0; i <= bays; i++) {
      const x = -leg + 2 * leg * i / bays;
      const gap = Math.round(x / railPitch - .5) + .5;
      trestle(gap * railPitch);
    }
    block(espresso, 0, .34, 0, 2 * leg + .16, .072, .078);
    for (const x of [-leg - .03, leg + .03]) block(brass, x, .34, 0, .024, .074, .080);
    slab(espresso, halfWidth, .063, .713, .038, .005);
    slab(walnut, halfWidth, 0, .747, .042, .005);
    slab(brass, halfWidth, .078, .7485, .004, .001);
    slab(felt, halfWidth, .082, deskHeight, .004, .001);
    piece(feltPrint(halfWidth), ink, 0, deskHeight + .0002, 0);
    const diamondsPerSide = Math.floor((halfWidth - .20) / railPitch);
    const inlay = (x: number, z: number) => {
      const marker = new PlaneGeometry(.018, .018).toNonIndexed().rotateX(-Math.PI / 2).rotateY(Math.PI / 4);
      piece(marker, brass, x, .7478, z);
    };
    for (const edge of [-1, 1]) {
      for (let i = -diamondsPerSide; i <= diamondsPerSide; i++) inlay(i * railPitch, edge * (tableHalfDepth - .039));
      inlay(edge * (halfWidth - .039), 0);
    }
    // The felt spans the extension leaves. Their joinery remains visible in the walnut rim and apron.
    const extensions = Math.round((halfWidth - baseTableHalfWidth) / railPitch);
    for (let bay = 0; bay < extensions; bay++) {
      const joint = baseTableHalfWidth - .24 + bay * railPitch;
      for (const side of [-1, 1]) for (const edge of [-1, 1]) {
        block(espresso, side * joint, .7475, edge * (tableHalfDepth - .039), .0025, .001, .073, .0004);
        block(espresso, side * joint, .726, edge * (tableHalfDepth + .0045), .0025, .031, .002, .0004);
      }
    }
    flush(frame);
  };
  setHalfWidth(baseTableHalfWidth);
  // A three-sided dealer tray leaves the thumb end of the pack exposed.
  const { x: cx, z: cz } = drawPile;
  block(walnut, cx, .755, cz, cardWidth + .036, .010, cardLength + .034, .003);
  for (const side of [-1, 1]) {
    block(walnut, cx + side * (cardWidth / 2 + .010), .778, cz - .005, .010, .036, cardLength + .017, .002);
  }
  block(walnut, cx, .778, cz - (cardLength / 2 + .010), cardWidth + .030, .036, .010, .002);
  const paper = new MeshStandardMaterial({ color: '#f4e9d4', roughness: .94 });
  const edges = new MeshStandardMaterial({ color: '#ab9b86', roughness: .94 });
  block(paper, cx, .775, cz, cardWidth, .030, cardLength, .0015);
  for (let i = 0; i < 5; i++) {
    block(edges, cx, .764 + i * .005, cz, cardWidth + .0003, .0005, cardLength + .0003, .00015);
  }
  const print = document.createElement('canvas');
  print.width = 160; print.height = 224;
  const face = print.getContext('2d')!;
  face.fillStyle = '#efe4cc'; face.fillRect(0, 0, 160, 224);
  face.fillStyle = '#83433f'; face.fillRect(7, 7, 146, 210);
  face.strokeStyle = '#b57763'; face.lineWidth = 1.5;
  face.save(); face.beginPath(); face.rect(12, 12, 136, 200); face.clip();
  for (let offset = -220; offset < 380; offset += 13) {
    face.beginPath(); face.moveTo(offset, 0); face.lineTo(offset + 224, 224);
    face.moveTo(offset, 0); face.lineTo(offset - 224, 224); face.stroke();
  }
  face.restore(); face.strokeStyle = '#e7c691'; face.strokeRect(12, 12, 136, 200);
  face.translate(80, 112); face.rotate(Math.PI / 4); face.fillStyle = '#763c39';
  face.fillRect(-22, -22, 44, 44); face.strokeRect(-22, -22, 44, 44);
  face.fillStyle = '#dfbe8e'; face.fillRect(-6, -6, 12, 12);
  const cardBack = new CanvasTexture(print);
  cardBack.colorSpace = SRGBColorSpace; cardBack.anisotropy = 8;
  piece(new PlaneGeometry(cardWidth, cardLength).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ map: cardBack, roughness: .72 }), cx, .7903, cz);
  flush(table);

  const chair = new Group();
  chair.name = 'Upholstered dining chair';
  // The cushion is 50 × 45 cm, with its top 46.3 cm above the shoe soles.
  chair.scale.set(.8, .463 / .5665, .82);
  // The prefab stays out of the draw list; the scene owns its shared GPU resources.
  chair.visible = false;
  scene.add(chair);
  footShadow(0, .045, .94, .81);
  for (const side of [-1, 1]) for (const end of [-1, 1]) {
    const foot = new Vector3(side * .278, .009, .045 + end * .25);
    footShadow(foot.x, foot.z, .16, .16);
    const joint = new Vector3(side * .216, .495, .045 + end * .19);
    const cap = foot.clone().lerp(joint, .095);
    strut(brass, foot, cap, .052, .052);
    strut(walnut, cap, joint, .052, .052);
  }
  block(walnut, 0, .466, .045, .55, .071, .52, .025);
  block(seam, 0, .494, .065, .62, .049, .54, .024);
  piece(makeCushion(.622, .089, .55, .044, chair.scale), upholstery, 0, .522, .065);
  for (const x of [-.243, .243]) {
    strut(walnut, new Vector3(x, .47, -.14), new Vector3(x, .998, -.237), .041, .046);
  }
  const backFrame = new RoundedBoxGeometry(.614, .36, .105, 1, .034);
  mapFurnitureGrain(backFrame, 'x');
  piece(backFrame.rotateX(-.15), walnut, 0, .913, -.228);
  piece(makeCushion(.583, .325, .084, .032, chair.scale).rotateX(-.15), upholstery, 0, .915, -.183);
  for (const x of [-.243, .243]) {
    const plug = new CircleGeometry(.011, 8).toNonIndexed().rotateY(Math.PI).translate(x, .033, -.0535);
    piece(plug.rotateX(-.15), brass, 0, .913, -.228);
  }
  flush(chair);
  // Keep the same shader when an individual chair starts to fade on departure.
  for (const part of chair.children) {
    if (part instanceof Mesh && !part.material.transparent) part.material.blending = NoBlending;
  }
  const coasterCanvas = document.createElement('canvas');
  coasterCanvas.width = coasterCanvas.height = 128;
  const cork = coasterCanvas.getContext('2d')!;
  cork.fillStyle = '#aa815b'; cork.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2600; i++) {
    cork.fillStyle = i % 3 ? '#59412d4d' : '#edc59770';
    cork.fillRect(i * 43 % 127, (i * 73 + 13 * Math.floor(i / 13)) % 131, 1.6, 1.25);
  }
  cork.strokeStyle = '#604932'; cork.lineWidth = 2.5;
  cork.beginPath(); cork.arc(64, 64, 55, 0, 2 * Math.PI); cork.stroke();
  const corkMap = new CanvasTexture(coasterCanvas);
  corkMap.colorSpace = SRGBColorSpace;
  const coaster = new Mesh(new CylinderGeometry(drinkPlace.radius, drinkPlace.radius, drinkPlace.coasterHeight, 18),
    new MeshStandardMaterial({ map: corkMap, roughness: .92 }));
  coaster.name = 'Cork coaster';
  coaster.position.set(drinkPlace.x, deskHeight + drinkPlace.coasterHeight / 2, drinkPlace.z);
  coaster.visible = false;
  coaster.receiveShadow = true;
  scene.add(coaster);
  const walkingShadow = new Mesh(new PlaneGeometry(.72, .82).rotateX(-Math.PI / 2), contact);
  walkingShadow.visible = false;
  scene.add(walkingShadow);
  return { chair, coaster, walkingShadow, cardBack, setHalfWidth };
};

export type PokerFurniture = ReturnType<typeof makePokerFurniture>;

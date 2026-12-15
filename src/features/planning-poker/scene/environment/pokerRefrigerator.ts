import {
  AdditiveBlending, BoxGeometry, BufferAttribute, CanvasTexture, Color, CylinderGeometry, Group,
  LatheGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, Vector2,
} from 'three';
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeFridgeRat } from './pokerRat';

const shelf = -196;

const bulbHalo = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const glow = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  glow.addColorStop(0, '#fffac255');
  glow.addColorStop(.18, '#ffb55266');
  glow.addColorStop(.47, '#ef962622');
  glow.addColorStop(1, '#e3711300');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 256, 256);
  const plane = new Mesh(new PlaneGeometry(457, 457), new MeshBasicMaterial({
    map: new CanvasTexture(canvas), blending: AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false,
  }));
  plane.position.set(0, 321, -107);
  return plane;
};

// The interior has its own baked lamplight, independent of the room switch.
// Avoid adding another real-time light and shadow pass to the entire room.
const fillRefrigerator = (interior: Group, lining: Group) => {
  const surfaces: BufferGeometry[] = [];
  const enamel = '#bcc2b7', steel = '#8c9594';
  const surface = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const color = new Color();
  let onDoor = false;
  const place = (part: BufferGeometry, tint: string, emitting = false) => {
    const { position, normal } = part.attributes;
    const rgb = new Float32Array(position.count * 3);
    color.set(tint);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      const dx = -x, dy = 322 - y, dz = -222 - z;
      const d = Math.max(1, Math.hypot(dx, dy, dz));
      const diffuse = Math.max(0, (dx * normal.getX(i) + dy * normal.getY(i) + dz * normal.getZ(i)) / d);
      const edge = Math.min(1, Math.max(.2, (420 - Math.abs(x)) / 112), Math.max(.23, (614 - Math.abs(y)) / 98));
      const shade = Math.min(1, .32 + Math.abs(y - shelf) / 170);
      let brightness = edge * (.033 + (diffuse + .22) * (y < shelf - 1 ? .055 : 1.32 / (1 + d * d / 96000)));
      if (onDoor) {
        brightness = .063 + (diffuse + .24) * .28 * (.56 - x / 880) / (1 + d * d / 220000);
      } else if (Math.abs(y - shelf) < 1) {
        const shadow = (cx: number, cz: number, w: number, h: number) =>
          Math.exp(-(((x - cx) / w) ** 2 + ((z - cz) / h) ** 2));
        brightness *= 1 - .98 * Math.max(shadow(-96, -233, 221, 130), shadow(104, -154, 146, 97),
          shadow(-164, -47, 147, 20), shadow(-103, -148, 79, 52), shadow(115, -109, 57, 34));
      } else brightness *= shade;
      rgb[i * 3] = color.r * (emitting ? 1 : brightness * 1.2);
      rgb[i * 3 + 1] = color.g * (emitting ? 1 : brightness * .84);
      rgb[i * 3 + 2] = color.b * (emitting ? 1 : brightness * .56);
    }
    part.setAttribute('color', new BufferAttribute(rgb, 3));
    part.deleteAttribute('normal');
    part.deleteAttribute('uv');
    surfaces.push(part);
  };
  const block = (tint: string, x: number, y: number, z: number, w: number, h: number, d: number) =>
    place(new BoxGeometry(w, h, d, Math.ceil(w / 40), Math.ceil(h / 40), Math.ceil(d / 40)).translate(x, y, z), tint);
  const flush = (parent: Group) => {
    parent.add(new Mesh(mergeGeometries(surfaces)!, surface));
    for (const shape of surfaces) shape.dispose();
    surfaces.length = 0;
  };
  place(new PlaneGeometry(784, 1196, 28, 40).translate(0, 0, -485), enamel);
  for (const side of [-1, 1]) {
    place(new PlaneGeometry(475, 1196, 12, 32).rotateY(-side * Math.PI / 2).translate(side * 391, 0, -248), enamel);
    place(new PlaneGeometry(784, 480, 20, 12).rotateX(side * Math.PI / 2).translate(0, side * 593, -249), steel);
    for (const y of [-478, -211, 76, 254]) block(steel, side * 382, y, -268, 18, 19, 359);
    block('#444845', side * 387, 0, -12, 12, 1186, 9);
  }
  for (let i = 0; i < 4; i++) block('#858577', 0, -367 - 19 * i, -480, 308, 6, 14);
  for (const y of [-481, shelf]) {
    place(new PlaneGeometry(776, 443, y === shelf ? 62 : 8, y === shelf ? 33 : 6)
      .rotateX(-Math.PI / 2).translate(0, y, -250), enamel);
    block('#515654', 0, y - 10, -28, 778, 19, 18);
    block('#a4a599', 0, y - 3, -26, 779, 6, 22);
  }
  // Old brass socket with a knurled ring and a bare, pear-shaped bulb.
  const cylinder = (top: number, bottom: number, y: number, h: number, tint: string) =>
    place(new CylinderGeometry(top, bottom, h, 22).translate(0, y, -222), tint);
  cylinder(6, 6, 514, 169, '#302721');
  cylinder(51, 36, 584, 20, steel);
  cylinder(15, 25, 452, 36, '#795430');
  cylinder(29, 29, 411, 52, '#995f36');
  for (const y of [435, 426, 396, 388]) cylinder(32, 32, y, 5, '#d4a972');
  const bulb = [[0, 273], [17, 276], [34, 286], [44, 303], [45, 326], [40, 341],
    [28, 360], [22, 380], [22, 391]].map(([r, y]) => new Vector2(r, y));
  place(new LatheGeometry(bulb, 32).translate(0, 0, -222), '#fff4bd', true);
  flush(interior);
  interior.add(bulbHalo());

  // A deep gasket and shallow pressed ribs on the inside of the door.
  onDoor = true;
  block(steel, 0, 0, 0, 809, 1197, 6);
  for (const side of [-1, 1]) {
    block('#35352e', 0, side * 597, -7, 826, 19, 15);
    block('#35352e', side * 405, 0, -7, 16, 1190, 15);
  }
  for (let x = -270; x <= 270; x += 90) block('#7f877f', x, 0, -6, 18, 937, 8);
  flush(lining);

  const rat = new Group();
  rat.name = 'Refrigerator resident';
  rat.position.y = shelf;
  interior.add(rat);
  return makeFridgeRat(rat);
};

export const makeRefrigerator = (kitchen: Group, door: Group, x: number) => {
  const hit = new Mesh(new PlaneGeometry(.89, 1.91), new MeshBasicMaterial({ visible: false }));
  hit.name = 'Refrigerator front';
  hit.position.set(x, 1.02, .87);
  const target = new Group();
  target.position.set(x, 1.33, .75);
  kitchen.add(target, hit);

  const interior = new Group();
  interior.name = 'Refrigerator interior';
  interior.scale.setScalar(.001);
  interior.visible = false;
  target.add(interior);
  const lining = new Group();
  lining.position.set(-.438, 0, -.052);
  lining.scale.setScalar(.001);
  lining.visible = false;
  door.add(lining);
  let animate: ReturnType<typeof fillRefrigerator> | undefined;
  let from = 0, to = 0, started = 0;
  const progress = (now: number) => {
    const progressMs = Math.max(0, now - started);
    if (progressMs >= Math.abs(to - from) * 950) return to;
    return from + Math.sign(to - from) * progressMs / 950;
  };

  const update = (open: boolean, now: number, reducedMotion: boolean) => {
    if (!open && !to && !from) return false;
    const goal = open ? 1 : 0;
    if (goal !== to || reducedMotion) {
      from = reducedMotion ? goal : progress(now);
      to = goal;
      started = now;
    }
    const t = progress(now);
    if (t === to) from = to;
    door.rotation.y = 1.96 * t * t * (3 - 2 * t);
    interior.visible = lining.visible = t > 0;
    if (open) animate ??= fillRefrigerator(interior, lining);
    if (!interior.visible) return open;
    animate?.(reducedMotion ? 0 : now / 1000);
    return !reducedMotion;
  };
  return { hit, target, width: .89, height: 1.27, update, isDoorMoving: () => from !== to };
};

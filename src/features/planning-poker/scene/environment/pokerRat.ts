import {
  BufferAttribute, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, DoubleSide, Group, LatheGeometry, Mesh,
  MeshBasicMaterial, PlaneGeometry, RepeatWrapping, SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Fibres run along the animal's spine. A fixed seed keeps the coat consistent on re-entry.
const furTexture = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#b0b0b0';
  ctx.fillRect(0, 0, 512, 512);
  let seed = 576;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 9800; i++) {
    const x = random() * 548 - 36, y = random() * 520 - 4;
    ctx.strokeStyle = random() < .43 ? '#ffffff68' : '#1c1c1c55';
    ctx.lineWidth = random() * 1.65 + .5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 8 + random() * 27, y + Math.sin(y / 11) * 3 + random() * 6 - 3);
    ctx.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

const tube = (points: number[][], thickness: number, tip = thickness, segments = 10) => {
  const path = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)));
  const shape = new TubeGeometry(path, segments, thickness, 6);
  const position = shape.attributes.position, normal = shape.attributes.normal;
  for (let i = 0; i < position.count; i++) {
    const taper = (tip - thickness) * shape.attributes.uv.getX(i);
    position.setXYZ(i, position.getX(i) + normal.getX(i) * taper,
      position.getY(i) + normal.getY(i) * taper, position.getZ(i) + normal.getZ(i) * taper);
  }
  return shape;
};

// Cross sections follow a continuous spine, with separate curves for girth and height.
const coat = (profile: number[][]) => {
  const spine = new CatmullRomCurve3(profile.map(([x, y, z]) => new Vector3(x, y, z)));
  const radius = new CatmullRomCurve3(profile.map(([,,, height, breadth]) => new Vector3(height, breadth, 0)));
  const shape = new PlaneGeometry(1, 1, 40, 40);
  const { position, uv } = shape.attributes;
  for (let i = 0; i < position.count; i++) {
    const t = uv.getX(i), theta = (uv.getY(i) * 2 - .5) * Math.PI;
    const c = spine.getPoint(t), r = radius.getPoint(t);
    const v = Math.sin(theta);
    position.setXYZ(i, c.x, c.y + v * r.x, c.z + Math.cos(theta) * r.y);
    uv.setXY(i, t * 1.42, uv.getY(i) * 2.8 + t * .1 * Math.cos(theta));
  }
  shape.computeVertexNormals();
  return shape;
};

// The pleats gather just above a folded band and soften into the crown.
const chefToque = () => {
  const profile = [[39, 0], [42, 2], [42, 5], [41, 6], [42, 31], [44, 32], [44, 35],
    [42, 36], [44, 43], [54, 60], [62, 79], [61, 93], [55, 103], [46, 109], [25, 115], [0, 115]];
  const hat = new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), 100);
  const { position } = hat.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    if (y < 37) continue;
    const a = Math.atan2(x, z);
    const folds = Math.min(1, (y - 36) / 12, (116 - y) / 19);
    const pleat = 1 - folds * (.079 * Math.cos(a * 20 + .005 * y) + .035 * Math.sin(a * 5));
    position.setXYZ(i, x * pleat, y + folds * 2.8 * Math.cos(a * 4), z * pleat);
  }
  hat.computeVertexNormals();
  return hat.rotateZ(.15).rotateX(-.09).translate(52, 59, 0);
};

/** A crouched brown rat on the shelf. Coordinates are in millimetres. */
export const makeFridgeRat = (parent: Group) => {
  const fur = new MeshBasicMaterial({ map: furTexture(), vertexColors: true, toneMapped: false });
  const skin = new MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: DoubleSide });
  const pieces: BufferGeometry[] = [];
  const tint = new Color(), belly = new Color('#fff1cf');
  const paint = (geometry: BufferGeometry, color: string, coat = false, shine = false) => {
    const { normal, position } = geometry.attributes;
    const rgb = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      const up = normal.getY(i), front = normal.getZ(i);
      tint.set(color);
      if (coat) tint.lerp(belly, Math.max(0, -up - .04));
      const key = Math.max(0, .93 * up + .24 * front - .16 * normal.getX(i));
      const light = shine ? 1 : (color === '#ffffff' ? .4 : .12) + key * 1.25 + .12 * Math.max(0, front);
      rgb[i * 3] = tint.r * light;
      rgb[i * 3 + 1] = tint.g * light * .85;
      rgb[i * 3 + 2] = tint.b * light * .73;
    }
    geometry.setAttribute('color', new BufferAttribute(rgb, 3));
    geometry.deleteAttribute('normal');
    pieces.push(geometry);
  };
  const oval = (x: number, y: number, z: number, w: number, h: number, d: number,
    color: string, angle = 0, coat = false, shine = false) => {
    const n = Math.max(w, h, d) < 10 ? 10 : 24;
    paint(new SphereGeometry(1, n, n / 2).scale(w, h, d).rotateZ(angle).translate(x, y, z), color, coat, shine);
  };
  const finish = (group: Group, material: MeshBasicMaterial, name: string) => {
    const mesh = new Mesh(mergeGeometries(pieces)!, material);
    mesh.name = name;
    group.add(mesh);
    for (const piece of pieces) piece.dispose();
    pieces.length = 0;
    return mesh;
  };

  paint(tube([[-183, 61, -260], [-251, 28, -250], [-313, 12, -208], [-330, 10, -129],
    [-259, 8, -66], [-144, 6, -45], [-74, 4, -62], [-20, 3, -95], [42, 2, -88]], 14, 2, 68), '#b88e7b');
  for (const side of [-1, 1]) {
    for (const [x, z] of [[-114, -235 + side * 96], [101, -170 + side * 61]]) {
      const foot = '#cf9682';
      oval(x, 12, z, 32, 10, 15, foot, -.22);
      for (let i = -1.5; i <= 1.5; i++) {
        const length = 50 - Math.abs(i) * 8;
        paint(tube([[x + 11, 12, z + i * 6], [x + 27, 8, z + i * 9], [x + length, 4, z + i * 11]], 4, 1.6, 6), foot);
      }
    }
  }
  finish(parent, skin, 'Tail and paws');

  const brown = '#c9b297';
  for (const side of [-1, 1]) {
    oval(-130, 77, -241 + side * 68, 67, 68, 46, brown, -.28, true);
    oval(77, 65, -177 + side * 51, 26, 61, 25, '#e1c8b0', .32, true);
  }
  finish(parent, fur, 'Haunches');
  paint(coat([[-224, 89, -256, 1, 1], [-205, 103, -254, 61, 64], [-157, 125, -244, 101, 100],
    [-86, 136, -230, 120, 110], [-14, 132, -207, 113, 99], [56, 128, -180, 95, 78],
    [96, 142, -159, 66, 64], [124, 145, -139, 1, 1]]), brown, true);
  const body = finish(parent, fur, 'Rat');

  const head = new Group();
  parent.add(head);
  head.position.set(65, 145, -175);
  paint(coat([[-32, 0, 0, 1, 1], [-3, 5, 0, 55, 55], [47, 7, 0, 70, 67],
    [86, -2, 0, 53, 56], [122, -15, 0, 34, 41], [156, -22, 0, 22, 24],
    [170, -18, 0, 1, 1]]), '#dbc6ab', true);
  const snout = finish(head, fur, 'Snout');
  for (const side of [-1, 1]) {
    // Thin, shallow pinnae with a rolled edge and a darker fold at the base.
    const z = side * 57;
    oval(30, 55, z, 29, 34, 9, '#c48167', .34);
    oval(32, 53, z + side * 4, 23, 28, 7, '#ac5f50', .34);
    paint(new TorusGeometry(26, 3.4, 6, 24).scale(1, 1.22, 1).rotateZ(.34)
      .translate(30, 55, z + side * 4), '#f3bd9e');
    oval(90, 15, side * 50, 11, 10, 10, '#120e0e');
    oval(91, 18, side * 59, 2.8, 2.1, 1.5, '#fff3d4', .43, false, true);
  }
  paint(chefToque(), '#ffffff');
  finish(head, skin, 'Ears, eyes and chef’s toque');
  oval(167, -15, 0, 10, 8, 12, '#d0907d');
  for (const side of [-1, 1]) {
    oval(175, -15, side * 5, 2, 2.5, 3, '#4d3025');
    for (let i = 0; i < 8; i++) {
      const x = 132 + i % 4 * 4, y = -29 + i * 2.1;
      const length = 135 - 4 * i;
      paint(tube([[x, y, side * 23], [x + i, y + (i - 4) * 4, side * 70],
        [x - 16 + i * 5, y + (i - 4) * 10, side * length]], 1.1, .6, 8), '#ccb79c', false, true);
    }
  }
  const whiskers = finish(head, skin, 'Whiskers');
  return (time: number) => {
    const breath = Math.sin(time * 5.3);
    const sniff = Math.sin(time * 29) * Math.max(0, Math.sin(time * 2.9));
    const look = Math.sin(time * .96) * Math.cos(time * 1.6);
    body.scale.y = 1 + .014 * breath;
    head.position.y = 145 + breath * 2;
    head.rotation.y = -.8 + look * .33;
    head.rotation.z = .12 + .19 * Math.sin(time * 1.7) + .022 * sniff;
    whiskers.rotation.x = sniff * .085;
    whiskers.position.y = 2 * sniff;
    snout.scale.z = 1 + .017 * sniff;
  };
};

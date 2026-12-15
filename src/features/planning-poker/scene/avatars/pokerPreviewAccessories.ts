import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Euler, Group, LatheGeometry,
  Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PreviewAppearance } from '../../model/pokerPreviewAppearance';
import { sculptHair, usesImportedHair } from './pokerHairstyles';
import { sculptSantaHat } from '../christmas/pokerSantaHat';

export type Point = [number, number, number];
const origin: Point = [0, 0, 0];
const unit: Point = [1, 1, 1];

// Keep the triangle indices when batching. Expanding every triangle into
// three vertices used to make even a single freckle cost 864 vertices.
const sphere = new SphereGeometry(1, 16, 10);
const trim = new SphereGeometry(1, 10, 6);
const stud = new SphereGeometry(1, 6, 4);

// Most participants initially wear the same look. Share only immutable
// geometry, never materials (each departing player fades independently).
const fittings = new Map<string, { geometry: BufferGeometry; count: number }>();
export const fitAccessory = (socket: Group, name: string, key: string, material: MeshStandardMaterial, build: () => Mesh) => {
  let item = fittings.get(key);
  const mesh = item ? new Mesh(item.geometry, material) : build();
  if (!item) {
    item = { geometry: mesh.geometry, count: 0 };
    fittings.set(key, item);
  }
  item.count++;
  mesh.name = name;
  mesh.castShadow = mesh.receiveShadow = true;
  socket.add(mesh);
  return {
    geometry: mesh.geometry,
    dispose() {
      mesh.removeFromParent();
      if (--item.count === 0) {
        fittings.delete(key);
        item.geometry.dispose();
      }
    },
  };
};

export class Sculpture {
  private pieces: BufferGeometry[] = [];

  shape(geometry: BufferGeometry, color: string, at: Point = origin, scale: Point = unit, turn: Point = origin) {
    const part = new BufferGeometry().copy(geometry);
    if (!part.index) part.setIndex(Array.from({ length: part.attributes.position.count }, (_, i) => i));
    part.deleteAttribute('uv');
    if (!part.hasAttribute('color')) {
      const rgb = new Color(color);
      const colors = new Float32Array(part.getAttribute('position').count * 3);
      for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
      part.setAttribute('color', new BufferAttribute(colors, 3));
    }
    part.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(...scale)));
    this.pieces.push(part);
  }

  oval(at: Point, scale: Point, color: string, turn: Point = origin) {
    const radius = Math.max(...scale);
    this.shape(radius < .008 ? stud : radius < .032 ? trim : sphere, color, at, scale, turn);
  }

  curve(points: Point[], radius: number, color: string, closed = false, sections = points.length * 2) {
    const path = new CatmullRomCurve3(points.map(point => new Vector3(...point)), closed);
    const geometry = new TubeGeometry(path, sections, radius, radius < .0025 ? 4 : 6, closed);
    this.shape(geometry, color);
    geometry.dispose();
  }

  profile(rings: ReadonlyArray<[number, number]>, color: string, at: Point, scale: Point) {
    const geometry = new LatheGeometry(rings.map(([r, y]) => new Vector2(r, y)), 32);
    this.shape(geometry, color, at, scale);
    geometry.dispose();
  }

  finishGeometry() {
    const geometry = mergeGeometries(this.pieces)!;
    for (const part of this.pieces) part.dispose();
    return geometry;
  }

  finish(material: MeshStandardMaterial) {
    const mesh = new Mesh(this.finishGeometry(), material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

const knit = '#303e50';
const knitRib = '#445568';

// Cross sections sampled on the man's skinned jaw. Each station runs from chin
// to cheek in millimetres with four radii measured around the head socket.
const jawSections = [
  [-5, 21, 89, 90, 91, 92], [-3, 21, 86, 88, 89, 89], [1, 24, 89, 89, 89, 89],
  [8, 31, 81, 83, 85, 88], [16, 44, 74, 78, 83, 86], [24, 61, 72, 78, 84, 88],
  [31, 78, 71, 78, 83, 88], [35, 90, 69, 77, 86, 96], [37, 95, 66, 77, 84, 90],
];

const sculptBeard = (s: Sculpture, beard: 'full' | 'short-boxed' | 'stubble' | 'chinstrap', skin: string, whiskers: string) => {
  const stubble = beard === 'stubble', full = beard === 'full';
  const vertices: number[] = [], indices: number[] = [], colors: number[] = [];
  const skinTone = new Color(skin), hairTone = new Color(whiskers), tint = new Color();
  for (let i = -24; i <= 24; i++) {
    const station = Math.abs(i / 3), section = Math.floor(station);
    const a = jawSections[section], b = jawSections[Math.min(section + 1, 8)];
    const sample = (i: number) => (a[i] + (b[i] - a[i]) * (station - section)) / 1000;
    const angle = i * Math.PI / 48;
    for (let row = 0; row <= 5; row++) {
      let t = Math.max(0, Math.min(1, (row - 1) / 3));
      if (beard === 'chinstrap') {
        // Keep a narrow band along the jaw, then sweep up to the sideburn.
        const climb = Math.max(0, (station - 5) / 3) ** 2;
        t = .72 * climb + t * Math.min(.60, .017 / (sample(1) - sample(0)));
      }
      const start = Math.min(2, Math.floor(t * 3));
      let r = sample(2 + start) + (sample(3 + start) - sample(2 + start)) * (t * 3 - start) + (full ? .010 : .004);
      let y = sample(0) + (sample(1) - sample(0)) * t;
      y -= (full ? .022 : stubble ? 0 : .006) * (1 - t);
      if (row === 0) { r -= .018; y += .001; }
      if (row === 5) { r -= .005; y += .0009; }
      vertices.push(Math.sin(angle) * r, y, .020 + Math.cos(angle) * r);
      const light = .87 + .09 * t + .045 * Math.sin(i * 2.6 + row * 3.3);
      tint.copy(hairTone).lerp(skinTone, stubble ? .50 + .28 * t ** 4 : .018);
      colors.push(tint.r * light, tint.g * light, tint.b * light);
      if (row < 5 && i < 24) {
        const n = (i + 24) * 6 + row;
        indices.push(n, n + 6, n + 1, n + 1, n + 6, n + 7);
      }
    }
  }
  const jaw = new BufferGeometry();
  jaw.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
  jaw.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  jaw.setIndex(indices);
  jaw.computeVertexNormals();
  s.shape(jaw, whiskers);
  jaw.dispose();
};

export const makeFaceDetails = (appearance: PreviewAppearance, skin: string, hair: string, material: MeshStandardMaterial) => {
  const s = new Sculpture();
  const whiskers = '#' + new Color(hair).multiplyScalar(.88).getHexString();
  const regular = appearance.model === 'regular';
  const freckles = '#' + new Color(skin).multiplyScalar(.57).getHexString();
  const browTone = '#' + new Color(hair).multiplyScalar(.68).getHexString();
  for (const side of [-1, 1]) {
    // A soft arch, thicker at the nose and tapering around the temple.
    const brow = new SphereGeometry(1, 12, 6);
    const points = brow.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      const u = points.getX(i) * side;
      const arch = 1 - (u - .04) ** 2;
      points.setXYZ(i, side * (.043 + u * .027),
        .134 - .0015 * u + (regular ? .0055 : .004) * arch + points.getY(i) * (regular ? .003 : .0039) * (1 - .42 * u),
        (regular ? .120 : .118) - .005 * u - .006 * Math.max(0, u) ** 2 + points.getZ(i) * .003);
    }
    brow.computeVertexNormals();
    s.shape(brow, browTone);
    brow.dispose();
    if (regular) for (const [x, y, z] of [[.042, .079, .107], [.052, .075, .104], [.059, .082, .102]])
      s.oval([side * x, y, z], [.0014, .0011, .0005], freckles, [0, side * .25, 0]);
  }
  const lipTone = '#' + new Color(skin).lerp(new Color('#a43f44'), regular ? .64 : .43).getHexString();
  s.oval([0, .0315, .111], [.022, .005, .004], lipTone);
  s.curve([[-.030, .039, .106], [-.018, .035, .112], [0, .034, .115], [.018, .035, .112], [.030, .0375, .106]],
    .0017, '#653730');
  const beard = appearance.model === 'guest' ? appearance.beard : 'none';
  if (beard === 'stubble') {
    const shade = '#' + new Color(whiskers).lerp(new Color(skin), .57).getHexString();
    for (const side of [-1, 1])
      s.oval([side * .017, .052, .120], [.019, .0049, .004], shade, [0, side * .23, side * -.14]);
  }
  if (beard !== 'none' && beard !== 'stubble' && beard !== 'chinstrap') {
    for (const side of [-1, 1]) {
      s.oval([side * .018, .052, .122], [.023, .0085, .008], whiskers, [0, side * .2, side * -.18]);
      s.curve([[side * .002, .054, .126], [side * .014, .055, .127], [side * .025, .052, .123],
        [side * .036, .048, .117]], .0042, whiskers);
    }
  }
  if (beard === 'full' || beard === 'short-boxed' || beard === 'stubble' || beard === 'chinstrap') {
    sculptBeard(s, beard, skin, whiskers);
  } else if (beard === 'goatee') {
    s.oval([0, .013, .109], [.014, .009, .006], whiskers);
    s.oval([0, -.003, .104], [.033, .023, .015], whiskers);
    for (const side of [-1, 1]) {
      s.curve([[side * .034, .052, .115], [side * .029, .034, .112],
        [side * .032, .017, .107], [side * .022, .002, .11]], .0055, whiskers);
    }
  } else if (beard === 'handlebar') {
    for (const side of [-1, 1]) {
      s.curve([[side * .012, .054, .124], [side * .033, .048, .121], [side * .053, .048, .113],
        [side * .062, .06, .108], [side * .059, .065, .109]], .0048, whiskers);
      s.oval([side * .035, .051, .12], [.018, .0085, .009], whiskers, [0, side * .25, -side * .18]);
    }
  }
  if (appearance.glasses !== 'none') {
    const style = appearance.glasses;
    const frames = { round: '#a88756', square: '#463e39', aviator: '#bd9e61', 'cat-eye': '#733642',
      browline: '#b6a98a', sunglasses: '#303b3c', hexagonal: '#a5b8bf' }[style];
    for (const side of [-1, 1]) {
      const cx = side * .044;
      const outline: Point[] = [];
      const steps = style === 'hexagonal' ? 24 : 28;
      for (let i = 0; i < steps; i++) {
        const theta = 2 * Math.PI * i / steps;
        const u = Math.cos(theta), v = Math.sin(theta);
        const squared = style === 'square' || style === 'sunglasses' || style === 'browline';
        const shape = (n: number) => squared ? Math.sign(n) * Math.abs(n) ** .66 : n;
        let x = cx + .037 * shape(u), y = .107 + (squared ? .024 : .029) * shape(v);
        if (style === 'hexagonal') {
          const radius = Math.cos(Math.PI / 6) / Math.cos((i % 4 - 2) * Math.PI / 12);
          x = cx + .039 * u * radius;
          y = .107 + .031 * v * radius;
        }
        if (style === 'sunglasses') x += side * .006 * v;
        if (style === 'aviator') {
          x += side * .006 * Math.max(-v, 0);
          y -= .009 * Math.max(-v, 0) * (1 + side * u);
        } else if (style === 'cat-eye') {
          const wing = Math.max(0, u * side);
          x += side * .012 * wing ** 3;
          y += .027 * wing ** 3;
        }
        outline.push([x, y, .146 - Math.abs(x) * .19]);
      }
      if (style === 'aviator' || style === 'sunglasses') {
        // The convex lens follows the wrap of the rim. A gradient suggests smoked green glass.
        const lens = new BufferGeometry(), vertices: number[] = [], colors: number[] = [];
        const top = new Color(style === 'aviator' ? '#263d40' : '#283039');
        const bottom = new Color(style === 'aviator' ? '#728783' : '#65564c'), tint = new Color();
        for (let i = 0; i < outline.length; i++) {
          const triangle = [[cx, .107, .146 - Math.abs(cx) * .19 + .002], outline[i], outline[(i + 1) % outline.length]];
          for (const [x, y, z] of triangle) {
            vertices.push(x, y, z);
            tint.copy(bottom).lerp(top, Math.max(0, Math.min(1, (y - .07) / .06)));
            colors.push(tint.r, tint.g, tint.b);
          }
        }
        lens.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
        lens.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
        lens.computeVertexNormals();
        s.shape(lens, '#ffffff');
        lens.dispose();
      }
      s.curve(outline, style === 'cat-eye' || style === 'sunglasses' ? .0042 : .0026, frames, true, style === 'hexagonal' ? 24 : 32);
      if (style === 'browline') s.curve(outline.slice(0, 15), .0048, '#4d3429', false, 20);
      const hinge = outline[side > 0 ? 1 : steps / 2 - 1];
      s.curve([hinge, [side * .094, .112, .088], [side * .103, .112, .024],
        [side * .099, .094, .001]], .0027, style === 'browline' ? '#4d3429' : frames);
      if (style === 'cat-eye' || style === 'sunglasses' || style === 'browline')
        s.oval([hinge[0], hinge[1], hinge[2] + .002], [.0034, .0015, .0018], '#d3b587');
    }
    s.curve([[-.008, .11, .145], [0, .115, .148], [.008, .11, .145]], .0028, frames);
    if (style === 'aviator') s.curve([[-.033, .133, .14], [0, .133, .146], [.033, .133, .14]], .0019, frames);
  }
  if (!usesImportedHair(appearance)) sculptHeadwear(s, appearance, skin, hair);
  return s.finish(material);
};

const capBill = (s: Sculpture, reach: number, color: string, thread: string) => {
  const vertices: number[] = [], indices: number[] = [], seam: Point[] = [];
  for (let i = 0; i <= 32; i++) {
    const u = i / 16 - 1, angle = u * 1.27, end = reach * (1 - .96 * u * u);
    for (const [offset, h] of [[0, .004], [end, .004], [end, 0], [0, 0]]) {
      vertices.push(Math.sin(angle) * (.103 + offset), .154 + h + .009 * u * u - .13 * offset, Math.cos(angle) * (.131 + offset));
    }
    seam.push([Math.sin(angle) * (.101 + end), .159 + .009 * u * u - .13 * end, Math.cos(angle) * (.127 + end)]);
    if (i === 32) continue;
    for (let side = 0; side < 4; side++) {
      const a = i * 4 + side, b = i * 4 + (side + 1) % 4;
      indices.push(a, b, a + 4, b, b + 4, a + 4);
    }
  }
  const brim = new BufferGeometry();
  brim.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
  brim.setIndex(indices);
  brim.computeVertexNormals();
  s.shape(brim, color);
  brim.dispose();
  s.curve(seam, .00085, thread, false, 34);
};

const sculptHeadwear = (s: Sculpture, look: PreviewAppearance, skin: string, hair: string) => {
  const hat = look.hat;
  sculptHair(s, look, skin, hair);
  if (look.santaHat) return sculptSantaHat(s, Math.PI / 4);
  if (hat === 'beanie' || hat === 'pom-beanie') {
    const pom = hat === 'pom-beanie';
    const yarn = pom ? '#943c43' : knit;
    const meridian = [[.11, .155], [.122, .171], [.122, .193], [.117, .214], [.104, .238],
      [.082, .259], [.052, .275], [.018, .282], [0, .283]];
    const crown = new LatheGeometry(meridian.map(([radius, y]) => new Vector2(radius, y)), 72);
    const p = crown.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const rib = .988 + .012 * Math.cos(18 * Math.atan2(x, z));
      p.setXYZ(i, x * rib, p.getY(i), z * rib);
    }
    crown.computeVertexNormals();
    s.shape(crown, yarn, [0, 0, -.006], [1, 1, 1.13]);
    crown.dispose();
    s.profile([[.115, .151], [.125, .157], [.126, .178], [.123, .19], [.119, .192]], pom ? '#d38a64' : knitRib, [0, 0, -.006], [1, 1, 1.13]);
    for (let i = 0; i < 34; i++) {
      const angle = i * 2 * Math.PI / 34;
      const sin = Math.sin(angle), cos = Math.cos(angle);
      s.curve([[sin * .124, .157, cos * .14 - .006], [sin * .126, .172, cos * .143 - .006],
        [sin * .123, .187, cos * .139 - .006]], .00145, yarn, false, 3);
    }
    if (pom) {
      const cream = '#f6e8cd';
      s.profile([[.125, .192], [.123, .201]], cream, [0, 0, -.006], [1, 1, 1.13]);
      s.oval([0, .309, -.027], [.048, .043, .048], cream);
      for (let i = 0; i < 9; i++) {
        const a = i * Math.PI * 2 / 9;
        s.oval([.038 * Math.sin(a), .313 + .011 * Math.cos(3 * a), -.027 + .038 * Math.cos(a)],
          [.014, .016, .014], i % 3 === 0 ? '#e2c6a9' : cream);
      }
    } else s.oval([.066, .172, .118], [.010, .006, .0026], '#cca775', [0, .49, 0]);
  } else if (hat === 'cap') {
    s.profile([[.111, .151], [.122, .164], [.121, .19], [.11, .22], [.08, .247],
      [.038, .259], [0, .261]], '#a84e38', [0, 0, -.004], [1, 1, 1.12]);
    capBill(s, .082, '#914635', '#b6765b');
    for (let i = 0; i < 6; i++) {
      const a = Math.PI * (i + .5) / 3;
      const seam: Point[] = [[.122,.165],[.122,.19],[.111,.220],[.081,.247],[.038,.259],[.009,.261]]
        .map(([radius, y]) => [Math.sin(a) * radius, y, -.004 + Math.cos(a) * radius * 1.12]);
      s.curve(seam, .0012, '#894530', false, 10);
    }
    s.oval([0, .261, -.004], [.012, .006, .012], '#824331');
    s.oval([0, .194, .124], [.015, .015, .003], '#f5d397', [-.27, 0, 0]);
  } else if (hat === 'visor') {
    s.profile([[.104, .153], [.117, .153], [.121, .156], [.120, .176], [.115, .179], [.107, .178]],
      '#50756e', [0, 0, .003], [1, 1, 1.25]);
    s.profile([[.121, .157], [.1215, .159]], '#ded0b1', [0, 0, .003], [1, 1, 1.25]);
    capBill(s, .078, '#436a61', '#90a692');
  } else if (hat === 'flat-cap') {
    s.profile([[.101,.155],[.111,.156],[.114,.166],[.111,.174]], '#645847', [0,0,-.005], [1,1,1.15]);
    capBill(s, .041, '#4d483e', '#6d6054');
    const cloth = new SphereGeometry(1, 40, 16, 0, Math.PI * 2, 0, Math.PI * .53);
    const p = cloth.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      p.setXYZ(i, x * .126, .166 + y * .092 - .014 * z, -.006 + .145 * z + .012 * (1-y));
    }
    cloth.computeVertexNormals();
    s.shape(cloth, '#817360');
    cloth.dispose();
    s.curve([[0,.153,.151],[0,.185,.141],[0,.231,.090],[0,.252,.028],[0,.258,-.006],
      [0,.256,-.067],[0,.235,-.122],[0,.190,-.143]], .0013, '#635d50');
    s.oval([0,.158,.151],[.0045,.002,.0045], '#806f54');
  } else if (hat === 'bucket') {
    s.profile([[.16, .134], [.163, .139], [.121, .17], [.114, .185], [.101, .233], [.093, .244],
      [0, .247]], '#c3a36e', [0, 0, -.005], [1, 1, 1.10]);
    s.profile([[.12, .17], [.116, .185], [.115, .19]], '#6c6446', [0, 0, -.005], [1, 1, 1.11]);
    s.curve(Array.from({ length: 32 }, (_, i) => {
      const a = i * Math.PI / 16;
      return [.154 * Math.sin(a), .143, -.005 + .169 * Math.cos(a)] as Point;
    }), .0013, '#e5cc98', true, 38);
  } else if (hat === 'beret') {
    s.profile([[.106, .159], [.114, .16], [.118, .18], [.114, .194], [.108, .198]], '#453338', origin, [1, 1, 1.12]);
    s.oval([-.022, .20, -.009], [.153, .058, .147], '#9d414c', [0, -.08, .14]);
    s.curve([[-.029, .254, -.01], [-.034, .267, -.009], [-.04, .271, -.014]], .0046, '#78303b');
    s.oval([.073, .194, .101], [.01, .009, .003], '#c6a36b', [.09, .5, .23]);
  } else if (hat === 'fedora') {
    const rings = [[.105, .163], [.16, .144], [.167, .148], [.168, .154], [.123, .17],
      [.12, .179], [.116, .198], [.108, .242], [.096, .253], [.079, .258], [.049, .245], [0, .241]];
    const crown = new LatheGeometry(rings.map(([r, y]) => new Vector2(r, y)), 44);
    const points = crown.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
      const brim = Math.max(0, (Math.hypot(x, z) - .12) / .05);
      const pinch = Math.max(0, (y - .201) / .06) * Math.max(0, z / .12);
      points.setXYZ(i, x * (1 - .27 * pinch), y + brim * (.009 * Math.abs(x) - .016 * z) / .16, z);
    }
    crown.computeVertexNormals();
    s.shape(crown, '#87765c', [0, 0, -.008], [1, 1, 1.12]);
    crown.dispose();
    s.profile([[.122, .171], [.123, .174], [.119, .196], [.117, .198]], '#514447', [0, 0, -.008], [1, 1, 1.12]);
    s.oval([-.119, .184, -.005], [.006, .01, .035], '#6a5756', [-.2, 0, 0]);
  } else if (hat === 'headphones') {
    const frame: Point[] = [[-.12, .116, -.003], [-.132, .184, -.012], [-.103, .243, -.017],
      [-.052, .264, -.018], [0, .271, -.018], [.052, .264, -.018], [.103, .243, -.017],
      [.132, .184, -.012], [.12, .116, -.003]];
    for (const z of [-.012, .012])
      s.curve(frame.map(([x, y, depth]) => [x, y, depth + z]), .004, '#bb9964');
    s.curve(frame.slice(2, 7), .016, '#35434b');
    for (const side of [-1, 1]) {
      s.oval([side * .103, .119, .005], [.027, .047, .039], '#302c30', [.12, 0, -.04 * side]);
      s.oval([side * .123, .119, .005], [.021, .043, .035], '#465862', [.12, 0, -.04 * side]);
      s.oval([side * .14, .12, .005], [.005, .029, .023], '#b39b6c', [.12, 0, -.04 * side]);
      s.oval([side * .145, .12, .005], [.003, .022, .017], '#384851', [.12, 0, -.04 * side]);
    }
  }
};

export const tumbler = { radius: .039, height: .104 };

const buildCocktailGeometry = () => {
  const s = new Sculpture();
  s.profile([[0, .009], [.052, .009], [.056, .019], [.064, .142], [0, .142]], '#ef8730', origin, unit);
  const lip = new TorusGeometry(.068, .0028, 5, 24);
  s.shape(lip, '#ddf0ed', [0, .175, 0], unit, [Math.PI / 2, 0, 0]);
  lip.dispose();
  const foot = new TorusGeometry(.054, .0026, 5, 22);
  s.shape(foot, '#bbd4d0', [0, .004, 0], unit, [Math.PI / 2, 0, 0]);
  foot.dispose();
  for (let i = 0; i < 5; i++) {
    const theta = (i + .37) * Math.PI * 2 / 5;
    const sin = Math.sin(theta), cos = Math.cos(theta);
    s.curve([[sin * .055, .013, cos * .055], [sin * .061, .084, cos * .061],
      [sin * .064, .136, cos * .064]], .00125, '#eec182', false, 4);
  }
  for (const [x, z, angle] of [[-.019, .017, .3], [.023, -.011, -.5]])
    s.oval([x, .143, z], [.021, .011, .017], '#ffe1a2', [.1, angle, .2]);
  s.oval([.047, .175, .033], [.027, .031, .0045], '#d77721', [-.15, .15, -.35]);
  s.oval([.047, .175, .038], [.021, .025, .0028], '#ffc066', [-.15, .15, -.35]);
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 2 / 5;
    s.curve([[.047, .175, .041], [.047 + .018 * Math.sin(angle), .175 + .021 * Math.cos(angle), .041]],
      .0008, '#ffdc8c', false, 2);
  }
  const contents = s.finishGeometry();
  const widthScale = tumbler.radius / .068, heightScale = tumbler.height / .175;
  contents.scale(widthScale, heightScale, widthScale);
  return { contents, glass: new CylinderGeometry(tumbler.radius, .055 * widthScale, tumbler.height, 28, 1, true) };
};

let cocktailGeometry: ReturnType<typeof buildCocktailGeometry> | undefined;

export const makeCocktail = (material: MeshStandardMaterial, glassMaterial: MeshStandardMaterial) => {
  const geometry = cocktailGeometry ??= buildCocktailGeometry();
  const group = new Group();
  const contents = new Mesh(geometry.contents, material);
  contents.castShadow = contents.receiveShadow = true;
  group.add(contents);
  const glass = new Mesh(geometry.glass, glassMaterial);
  glass.position.y = tumbler.height / 2;
  group.add(glass);
  return group;
};

export const releaseCocktailGeometry = () => {
  cocktailGeometry?.contents.dispose();
  cocktailGeometry?.glass.dispose();
  cocktailGeometry = undefined;
};

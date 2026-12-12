import {
  BufferAttribute, BufferGeometry, Color, MathUtils, Matrix4, MeshStandardMaterial, Object3D,
  Ray, SkinnedMesh, Vector3,
} from 'three';
import type { PreviewAppearance } from '../../model/pokerPreviewAppearance';
import { Sculpture, type Point } from './pokerPreviewAccessories';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

type PatternPoint = [number, number];
type Garment = PreviewAppearance['garment'];

const fittedPatterns = new Map<Garment, ReturnType<typeof measureCloth>>();
const jackets = new Map<BufferGeometry, BufferGeometry>();

// Recut the man's long-sleeved shell in its GLB bind pose. The original vertex
// weights carry the shaped sleeves, darker rib cuffs and gathered hem through a sip.
export const bomberShell = (original: BufferGeometry, bindTransform: Matrix4) => {
  const existing = jackets.get(original);
  if (existing) return existing;
  const jacket = original.clone(), points = jacket.getAttribute('position');
  const shade = new Float32Array(points.count * 3), p = new Vector3();
  const inverse = bindTransform.clone().invert();
  for (let i = 0; i < points.count; i++) {
    p.fromBufferAttribute(points, i).applyMatrix4(bindTransform);
    const x = Math.abs(p.x), cuff = MathUtils.smoothstep(x, .515, .540);
    const belt = 1 - MathUtils.smoothstep(p.y, 1.050, 1.070);
    const collar = (1 - MathUtils.smoothstep(x, .072, .123)) * MathUtils.smoothstep(p.y, 1.510, 1.545);
    const rib = Math.max(cuff, belt, collar);
    if (x < .20) {
      p.x *= 1.068 - .12 * belt;
      p.z += Math.sign(p.z - .06) * (.007 - .012 * belt);
    } else {
      p.y = 1.44 + (p.y - 1.44) * (1.075 - .13 * cuff);
    }
    const tint = 1 - .47 * rib;
    shade.set([tint, tint, tint], i * 3);
    p.applyMatrix4(inverse);
    points.setXYZ(i, p.x, p.y, p.z);
  }
  jacket.setAttribute('color', new BufferAttribute(shade, 3));
  jackets.set(original, jacket);
  return jacket;
};

// Sample the author's skin-bound fabric in the chest joint's local frame.
// A pattern can then follow the actual bust and shoulders on either rig.
const measureCloth = (cut: Object3D, chest: Object3D) => {
  const triangles: [Vector3, Vector3, Vector3][] = [];
  cut.parent!.updateWorldMatrix(true, true);
  const inverseChest = new Matrix4().copy(chest.matrixWorld).invert();
  cut.traverse(part => {
    if (!(part instanceof SkinnedMesh)) return;
    const meshToChest = new Matrix4().multiplyMatrices(inverseChest, part.matrixWorld);
    const g = part.geometry, bones = g.getAttribute('skinIndex'), weights = g.getAttribute('skinWeight');
    const torso = part.skeleton.bones.map(bone => /^(Chest|Torso|Abdomen|Hips|Neck|Shoulder[LR])$/.test(bone.name));
    const points = Array.from({ length: g.getAttribute('position').count }, (_, i) => {
      let onBody = false;
      for (let j = 0; j < 4; j++) {
        if (weights.getComponent(i, j) > .12 && torso[bones.getComponent(i, j)]) onBody = true;
      }
      return onBody ? part.getVertexPosition(i, new Vector3()).applyMatrix4(meshToChest) : undefined;
    });
    const indices = g.getIndex();
    for (let i = 0; i < (indices?.count ?? points.length); i += 3) {
      const a = points[indices?.getX(i) ?? i], b = points[indices?.getX(i + 1) ?? i + 1], c = points[indices?.getX(i + 2) ?? i + 2];
      if (a && b && c) triangles.push([a, b, c]);
    }
  });
  const ray = new Ray(), hit = new Vector3();
  const sample = (x: number, y: number, back: boolean) => {
    ray.origin.set(x, y, back ? -.4 : .4);
    ray.direction.set(0, 0, back ? 1 : -1);
    let depth = back ? 1 : -1;
    for (const [a, b, c] of triangles) {
      if (ray.intersectTriangle(a, b, c, false, hit)) depth = back ? Math.min(depth, hit.z) : Math.max(depth, hit.z);
    }
    return Math.abs(depth) < .28 ? depth : undefined;
  };
  const measured = new Map<string, number>();
  return (x: number, y: number, back: boolean) => {
    x = Math.abs(x);
    const key = [Math.round(x * 1000), Math.round(y * 1000), back].join('/');
    const existing = measured.get(key);
    if (existing !== undefined) return existing;
    // A collar may bridge the open neckline. Extend the neighbouring fabric across its fold.
    const z = sample(x, y, back) ?? sample(x * .64, y - .012, back)
      ?? sample(Math.sign(x || 1) * .042, y - .025, back) ?? (back ? -.045 : .082);
    measured.set(key, z);
    return z;
  };
};

export const clearGarmentPatterns = () => {
  fittedPatterns.clear();
  for (const jacket of jackets.values()) jacket.dispose();
  jackets.clear();
};

export const makeGarmentDetails = (garment: Garment, outfit: string, material: MeshStandardMaterial,
  cut: Object3D, chest: Object3D) => {
  const cloth = fittedPatterns.get(garment) ?? measureCloth(cut, chest);
  fittedPatterns.set(garment, cloth);
  const s = new Sculpture();
  const tone = (factor: number) => '#' + new Color(outfit).multiplyScalar(factor).getHexString();
  const edge = tone(.57), highlight = tone(1.20), piping = tone(.76), pearl = '#e4d6bb', hardware = '#b69a72';
  const point = ([x, y]: PatternPoint, lift = .004, back = false): Point =>
    [x, y, cloth(x, y, back) + (back ? -lift : lift)];
  const seam = (points: PatternPoint[], radius = .0017, color = piping, lift = .004, back = false) => {
    const line = [point(points[0], lift, back)];
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .017);
      for (let j = 1; j <= steps; j++) line.push(point([
        MathUtils.lerp(a[0], b[0], j / steps), MathUtils.lerp(a[1], b[1], j / steps),
      ], lift, back));
    }
    s.curve(line, radius, color, false, line.length);
  };
  // Subdivide the cut panels so broad lapels and the breast pockets curve over the cloth.
  const panel = (corners: PatternPoint[], color: string, lift = .004) => {
    const vertices: number[] = [];
    const middle = (a: PatternPoint, b: PatternPoint): PatternPoint => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const tri = (a: PatternPoint, b: PatternPoint, c: PatternPoint, level: number) => {
      if (level === 0) { vertices.push(...point(a, lift), ...point(b, lift), ...point(c, lift)); return; }
      const ab = middle(a, b), bc = middle(b, c), ca = middle(c, a);
      tri(a, ab, ca, level - 1); tri(ab, b, bc, level - 1);
      tri(ca, bc, c, level - 1); tri(ab, bc, ca, level - 1);
    };
    for (let i = 1; i < corners.length - 1; i++) {
      const [a, b, c] = [corners[0], corners[i], corners[i + 1]];
      if ((b[0] - a[0]) * (c[1] - a[1]) < (b[1] - a[1]) * (c[0] - a[0])) tri(a, c, b, 2);
      else tri(a, b, c, 2);
    }
    const triangles = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
    const g = mergeVertices(triangles);
    g.computeVertexNormals(); s.shape(g, color); g.dispose(); triangles.dispose();
  };
  const button = (x: number, y: number, color: string, radius = .0055, lift = .008) => {
    s.oval(point([x, y], lift), [radius, radius, .0026], color);
  };
  const placket = (top: number, hem: number, color: string, width: number) => {
    for (let y = top; y > hem + .0001; y -= .041) {
      const bottom = Math.max(hem, y - .041);
      panel([[-width, y], [width, y], [width, bottom], [-width, bottom]], color, .004);
    }
  };
  const collar = (tipped: boolean) => {
    for (const side of [-1, 1]) {
      const wing: PatternPoint[] = [[side * .010, .156], [side * .047, .170], [side * .078, .158],
        [side * .087, .140], [side * .051, .111], [side * .023, .145]];
      panel(wing, tipped ? piping : highlight, .006);
      if (tipped) seam([wing[3], wing[4], wing[5]], .0016, pearl, .008);
    }
  };
  if (garment === 'tee') {
    seam([[-.076,.139],[-.061,.135],[-.034,.128],[0,.125],[.034,.128],[.061,.135],[.076,.139]], .0034, edge);
    seam([[-.074,.135],[-.043,.127],[0,.121],[.043,.127],[.074,.135]], .0010, highlight);
    // Woven emblem at the left breast, small enough to read as embroidery.
    panel([[.042,.042],[.075,.046],[.072,.034],[.040,.030]], pearl);
    panel([[.040,.027],[.069,.031],[.066,.023],[.038,.019]], edge);
  } else if (garment === 'blouse') {
    // Bias-cut binding, paired pintucks, and a tiny clasp at the keyhole.
    seam([[-.061,.125],[-.049,.103],[-.029,.080],[0,.074],[.029,.080],[.049,.103],[.061,.125]], .003, highlight);
    for (const side of [-1, 1]) for (const x of [.024, .038, .052]) {
      seam([[side*x,.071],[side*(x+.008),.047],[side*(x+.012),.015],[side*(x+.011),-.018]], .0018, highlight);
    }
    panel([[0,.072],[-.007,.050],[0,.032],[.007,.050]], edge);
    button(0,.072,hardware,.005);
    seam([[-.10,.104],[-.07,.091],[0,.082],[.07,.091],[.10,.104]], .0019, piping, .003, true);
  } else if (garment === 'turtleneck') {
    // Measure the collar from the chest socket. Keep the rollover below
    // the jaw so the player's chin can move freely during a sip.
    const centre: Point = [0, 0, .010], oval: Point = [1, 1, .88];
    s.profile([[.091,.119],[.089,.134],[.073,.155],[.065,.169],[.061,.172]], outfit, centre, oval);
    s.profile([[.067,.151],[.073,.157],[.069,.177],[.065,.182],[.046,.181],[.043,.171]],
      highlight, centre, oval);
    s.profile([[.071,.150],[.073,.153],[.073,.156]], edge, centre, oval);
    for (const side of [-1, 1]) {
      seam([[side*.060,.140],[side*.100,.092],[side*.126,.039],[side*.137,.015]], .002, piping);
      seam([[side*.060,.138],[side*.105,.097],[side*.135,.060]], .002, piping, .004, true);
    }
  } else if (garment === 'cardigan') {
    for (const side of [-1, 1]) {
      const cord: PatternPoint[] = [[side*.066,.118],[side*.055,.089],[side*.040,.059],[side*.024,.028],[side*.006,0]];
      seam(cord, .008, piping, .004);
      seam(cord.map(([x,y])=>[x+side*.006,y] as PatternPoint), .0018, highlight, .008);
      seam([[side*.055,-.110],[side*.071,-.104],[side*.091,-.096]], .0047, edge);
    }
    placket(.006,-.202,piping,.009);
    for (const y of [-.023,-.076,-.129,-.181]) button(0,y,hardware,.0058);
  } else if (garment === 'blazer') {
    for (const side of [-1,1]) {
      const at = (x:number,y:number): PatternPoint => [side*x,y];
      panel([at(.038,.138),at(.083,.131),at(.101,.094),at(.052,.083),at(.066,.103)], piping, .007);
      panel([at(.073,.109),at(.110,.086),at(.067,.04),at(.010,-.048),at(.034,.039)], highlight, .007);
      seam([at(.010,-.052),at(.036,.005),at(.065,.048),at(.109,.086)], .0014, edge, .010);
      seam([at(.051,-.128),at(.076,-.121),at(.097,-.113)], .003, edge);
    }
    panel([[.059,.035],[.068,.052],[.078,.040],[.089,.049],[.094,.042],[.091,.031]], '#e8dfce', .008);
    seam([[.057,.032],[.073,.034],[.094,.037]], .0026, edge, .011);
    for (const y of [-.073,-.122]) button(.005,y,'#5c493d',.0055);
    seam([[0,.084],[0,.031],[0,-.052],[0,-.129],[0,-.204]], .0016, edge, .003, true);
  } else if (garment === 'hoodie') {
    for (const side of [-1,1]) {
      const x = side*.046, y = side < 0 ? -.012 : -.032;
      button(x,.148,hardware,.0068);
      seam([[x,.148],[x-side*.006,.106],[x-side*.011,.043],[x-side*.007,y]], .0028, '#ddd5bb', .010);
      s.oval(point([x-side*.007,y-.004], .011), [.0038,.0067,.0029], '#917b5b');
      seam([[side*.083,-.139],[side*.103,-.166],[side*.106,-.202]], .0024, piping, .004);
    }
  } else if (garment === 'henley') {
    const neck: PatternPoint[] = [[-.082,.161],[-.064,.140],[-.030,.124],[0,.120],[.030,.124],[.064,.140],[.082,.161]];
    seam(neck, .006, edge, .005);
    seam(neck.map(([x, y]) => [x, y - .005]), .0016, highlight, .009);
    placket(.120, .014, piping, .013);
    panel([[-.011,.123],[.011,.123],[0,.093]], '#302825', .011);
    for (const y of [.088,.058,.028]) button(.001, y, pearl, .0048, .011);
    seam([[-.011,.020],[.011,.020]], .0012, highlight, .009);
    for (const side of [-1,1]) seam([[side*.084,.159],[side*.114,.119],[side*.152,.059]], .002, piping);
  } else if (garment === 'polo') {
    placket(.154,.069,piping,.010);
    collar(true);
    for (const y of [.128,.089]) button(0,y,pearl,.0046);
    seam([[-.103,.105],[-.066,.127],[0,.137],[.066,.127],[.103,.105]], .0031, pearl, .003, true);
  } else if (garment === 'overshirt') {
    collar(false);
    for (const side of [-1,1]) {
      const at=(x:number,y:number): PatternPoint=>[side*x,y];
      panel([at(.045,.036),at(.10,.033),at(.10,-.022),at(.071,-.037),at(.042,-.021)], piping);
      panel([at(.043,.040),at(.102,.037),at(.100,.019),at(.070,.009),at(.043,.019)], highlight,.008);
      button(side*.071,.021,hardware,.0043,.012);
    }
    for (const y of [-.049,-.104,-.159,-.214]) button(.008,y,hardware,.0047);
    seam([[-.133,.064],[-.085,.069],[-.040,.073],[0,.074],[.040,.073],[.085,.069],[.133,.064]],.0025,piping,.003,true);
  } else {
    // An MA-1 high collar, narrow contrast zip tape and zipped hand pockets.
    placket(.142,-.307,edge,.0075);
    seam([[0,.145],[0,.086],[0,.042],[0,-.032],[0,-.105],[0,-.185],[0,-.243],[0,-.301]],.0017,hardware,.008);
    panel([[-.010,.054],[-.002,.057],[.003,.034],[-.004,.031]],hardware,.012);
    for (const side of [-1,1]) {
      seam([[side*.070,-.122],[side*.088,-.154],[side*.102,-.184]],.005,piping,.004);
      button(side*.071,-.125,hardware,.0045,.009);
    }
    seam([[-.130,.069],[-.084,.053],[0,.038],[.084,.053],[.130,.069]],.0022,piping,.003,true);
  }
  return s.finish(material);
};

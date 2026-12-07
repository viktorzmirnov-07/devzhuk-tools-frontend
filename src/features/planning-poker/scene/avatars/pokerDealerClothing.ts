import { BoxGeometry, BufferAttribute, BufferGeometry, MathUtils, Vector3 } from 'three';
import type { MeshStandardMaterial } from 'three';
import { Sculpture, type Point } from './pokerPreviewAccessories';
import { cardLength, cardWidth } from '../props/pokerPlayingPieces';

const panel = (s: Sculpture, vertices: Point[], color: string) => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(vertices.flat()), 3));
  const index: number[] = [];
  for (let i = 1; i < vertices.length - 1; i++) index.push(0, i, i + 1);
  const [a, b, c] = vertices;
  if ((b[0] - a[0]) * (c[1] - a[1]) < (b[1] - a[1]) * (c[0] - a[0])) index.reverse();
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  s.shape(geometry, color);
  geometry.dispose();
};

export const makeDealerUniform = (material: MeshStandardMaterial) => {
  const s = new Sculpture();
  // Chest-local samples follow the rig's actual shirt surface down to its waist.
  const front = [
    [.141, .058, .067], [.113, .067, .081], [.085, .062, .103], [.062, .052, .118],
    [.041, .042, .135], [.02, .033, .147], [0, .026, .150], [-.037, .014, .143], [-.078, 0, .124],
  ];
  for (const side of [-1, 1]) {
    for (let i = 1; i < front.length; i++) {
      const [y, x, z] = front[i - 1], [ny, nx, nz] = front[i];
      panel(s, [[0, y, z], [side * x, y, z], [side * nx, ny, nz], [0, ny, nz]], '#f8f5eb');
      panel(s, [[side * x, y, z], [side * (x + .016), y, z - .004], [side * (nx + .015), ny, nz - .003], [side * nx, ny, nz]], '#363943');
    }
    panel(s, [[side * .039, .152, .058], [side * .08, .122, .079], [side * .048, .070, .117],
      [side * .009, .112, .091]], '#e1ddd1');
    panel(s, [[side * .039, .151, .063], [side * .075, .121, .086], [side * .047, .079, .119],
      [side * .008, .115, .095]], '#fffdf2');
    // Two facets and a raised fold give the silk bow distinct flared wings.
    const neck: Point = [side * .009, .102, .116], edge: Point = [side * .066, .121, .121];
    const waist: Point = [side * .044, .101, .131], hem: Point = [side * .061, .081, .126];
    panel(s, [neck, edge, waist], '#502a36');
    panel(s, [neck, waist, hem], '#733748');
    panel(s, [edge, [side * .070, .099, .121], hem, waist], '#653142');
    s.curve([[side * .020, -.140, .122], [side * .048, -.135, .118], [side * .081, -.128, .106]], .0028, '#56535a');
  }
  s.oval([0, .103, .124], [.014, .015, .010], '#532739');
  for (const [y, z] of [[-.096, .124], [-.143, .122], [-.188, .119]])
    s.oval([0, y, z], [.006, .006, .003], '#b09668');
  // Brass badge with a black enamel spade, above the breast welt.
  panel(s, [[.042, .042, .134], [.105, .048, .111], [.106, .026, .124], [.044, .018, .144]], '#b59356');
  panel(s, [[.045, .039, .136], [.102, .044, .116], [.103, .029, .125], [.047, .022, .144]], '#e8cb90');
  panel(s, [[.051, .031, .140], [.055, .037, .138], [.059, .031, .137], [.055, .028, .140]], '#30313a');
  s.curve([[.064, .032, .136], [.077, .034, .130], [.096, .036, .124]], .0015, '#54443c');
  return s.finish(material);
};

// A close tapered nape, a cut around the ears, and a swept side part. The
// underlying head asset ends at the hairline, so the shell is closed there.
export const makeDealerHair = (skin: string, material: MeshStandardMaterial) => {
  const s = new Sculpture();
  // The source coiffure includes the scalp and ears. Complete the silhouette
  // around the temples before fitting the cropped haircut.
  s.oval([0, .116, .003], [.094, .090, .092], skin);
  for (const side of [-1, 1]) {
    s.oval([side * .089, .090, .008], [.016, .028, .017], skin);
    s.oval([side * .102, .091, .011], [.003, .014, .008], '#75493b');
  }
  const scalp = (angle: number, t: number, lift = 0): Point => {
    const front = Math.cos(angle), side = Math.sin(angle);
    const hairline = .056 + .044 * front + .070 * Math.max(front, 0) ** 2
      + .047 * Math.abs(side) ** 5 - .004 * side;
    const edge = Math.acos(MathUtils.clamp((hairline - .130) / .125, -1, 1));
    const polar = edge * (1 - t), radius = Math.sin(polar);
    return [(.110 + lift) * radius * side + .012 * t,
      .130 + (.115 + lift) * Math.cos(polar),
      .009 + (.143 + lift) * radius * front + .009 * t];
  };
  const vertices: number[] = [], indices: number[] = [];
  const segments = 48, rings = 13;
  for (let ring = 0; ring <= rings; ring++) {
    for (let segment = 0; segment <= segments; segment++) {
      vertices.push(...scalp(segment * 2 * Math.PI / segments, ring / rings));
      if (ring === rings || segment === segments) continue;
      const start = ring * (segments + 1) + segment, nextRing = start + segments + 1;
      indices.push(start, start + 1, nextRing, start + 1, nextRing + 1, nextRing);
    }
  }
  const cap = new BufferGeometry();
  cap.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
  cap.setIndex(indices);
  cap.computeVertexNormals();
  s.shape(cap, '#302c2b');
  cap.dispose();
  for (let i = 0; i < 14; i++) {
    const a = i * Math.PI * 2 / 14 - Math.PI;
    const swept = a < .45 ? 1 : -.8;
    const points = [.025, .19, .35, .5, .65, .77].map(t => scalp(a + swept * t, t, .0005));
    s.curve(points, i % 3 ? .0012 : .0018, i % 3 ? '#47403b' : '#5a5149');
  }
  return s.finish(material);
};

export const makeDealerSleeves = (arms: Vector3[][], material: MeshStandardMaterial) => {
  const s = new Sculpture();
  // Successive rings follow the elbow bend and leave a straight double cuff.
  // Positions come directly from the posed shoulder, elbow and wrist bones.
  for (const [shoulder, elbow, wrist] of arms) {
    const upper = elbow.clone().sub(shoulder).normalize(), lower = wrist.clone().sub(elbow).normalize();
    const elbowAxis = upper.clone().add(lower).normalize();
    const across = upper.clone().cross(lower).normalize();
    const rings = [
      { p: shoulder.clone().addScaledVector(upper, -.033), axis: upper, r: .050 },
      { p: shoulder.clone().lerp(elbow, .13), axis: upper, r: .063 },
      { p: shoulder.clone().lerp(elbow, .55), axis: upper, r: .055 },
      { p: shoulder.clone().lerp(elbow, .82), axis: upper, r: .049 },
      { p: elbow, axis: elbowAxis, r: .049 },
      { p: elbow.clone().lerp(wrist, .21), axis: lower, r: .049 },
      { p: elbow.clone().lerp(wrist, .65), axis: lower, r: .044 },
      { p: elbow.clone().lerp(wrist, .74), axis: lower, r: .045 },
      { p: wrist.clone().addScaledVector(lower, -.041), axis: lower, r: .036 },
      { p: wrist.clone().addScaledVector(lower, -.038), axis: lower, r: .039 },
      { p: wrist.clone().addScaledVector(lower, .004), axis: lower, r: .0355 },
      { p: wrist.clone().addScaledVector(lower, .004), axis: lower, r: .030 },
      { p: wrist.clone().addScaledVector(lower, -.011), axis: lower, r: .030 },
    ];
    const segments = 24, positions: number[] = [], cuffPositions: number[] = [];
    rings.forEach(({ p: center, axis, r: radius }, row) => {
      const front = across.clone().cross(axis).normalize();
      const target = row >= 8 ? cuffPositions : positions;
      for (let i = 0; i <= segments; i++) {
        const angle = i * 2 * Math.PI / segments;
        const point = center.clone().addScaledVector(across, radius * Math.cos(angle))
          .addScaledVector(front, radius * .94 * Math.sin(angle));
        target.push(...point.toArray());
        if (row === 8) positions.push(...point.toArray());
      }
    });
    for (const [points, color] of [[positions, '#eee9da'], [cuffPositions, '#fffbee']] as const) {
      const indices: number[] = [];
      const ringCount = points.length / (3 * (segments + 1));
      for (let ring = 0; ring < ringCount - 1; ring++) {
        for (let i = 0; i < segments; i++) {
          const start = ring * (segments + 1) + i, nextRing = start + segments + 1;
          indices.push(start, nextRing, start + 1, start + 1, nextRing, nextRing + 1);
        }
      }
      const surface = new BufferGeometry();
      surface.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
      surface.setIndex(indices);
      surface.computeVertexNormals();
      s.shape(surface, color);
      surface.dispose();
    }
    const link = wrist.clone().addScaledVector(lower, -.019);
    link.x += Math.sign(shoulder.x) * .034;
    s.oval([link.x, link.y, link.z], [.006, .006, .006], '#b89a60');
  }
  return s.finish(material);
};

/** The dealer cradles the deck in the left palm and deals from the right fingertips. */
export const makeDealerCards = (deckGrip: Vector3, dealingTip: Vector3, table: number, material: MeshStandardMaterial) => {
  const s = new Sculpture();
  const stock = new BoxGeometry(1, 1, 1);
  const deck = [deckGrip.x + .002, deckGrip.y + .017, deckGrip.z, -.17, .017, 0];
  const dealtCard = [dealingTip.x - .005, table + .0015, dealingTip.z + cardLength * .42, -.23, .0015, 0];
  for (const [x, y, z, yaw, depth, pitch] of [deck, dealtCard]) {
    const layer = (offset: number): Point => [x, y + offset * Math.cos(pitch), z + offset * Math.sin(pitch)];
    s.shape(stock, '#ece1c9', layer(0), [cardWidth, depth, cardLength], [pitch, yaw, 0]);
    s.shape(stock, '#6c3640', layer(depth / 2 + .0004), [cardWidth - .007, .0006, cardLength - .007], [pitch, yaw, 0]);
    s.shape(stock, '#c6a577', layer(depth / 2 + .0012), [.017, .0005, .017], [pitch, yaw + Math.PI / 4, 0]);
    s.shape(stock, '#63303d', layer(depth / 2 + .0018), [.010, .0005, .010], [pitch, yaw + Math.PI / 4, 0]);
  }
  stock.dispose();
  return s.finish(material);
};

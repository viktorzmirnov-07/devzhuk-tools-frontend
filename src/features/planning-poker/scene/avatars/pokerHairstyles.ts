import { BufferAttribute, BufferGeometry, Color, MathUtils } from 'three';
import type { PreviewAppearance } from '../../model/pokerPreviewAppearance';
import type { Point, Sculpture } from './pokerPreviewAccessories';

export const usesImportedHair = (look: PreviewAppearance) => {
  return !look.santaHat && look.hat === 'none' && (look.model === 'regular' ? look.hair === 'waves' : look.hair === 'quiff');
};

// Five radii, forehead through nape, sampled on the man's source scalp. The
// clipped sides of the crop follow this surface closely around the ears.
const shortCut = [
  [.04, .114, .077, .067, .070, .076], [.08, .120, .102, .084, .098, .102],
  [.12, .116, .107, .093, .110, .111], [.16, .113, .112, .090, .110, .109],
  [.18, .106, .103, .087, .104, .105], [.20, .088, .088, .078, .085, .092],
  [.215, .071, .074, .063, .073, .080], [.23, .054, .038, .038, .045, .052],
  [.239, .002, .002, .002, .002, .002],
];

const cropRadius = (y: number, a: number) => {
  const upper = shortCut.findIndex(row => row[0] >= y);
  if (upper === -1) return .002;
  const lo = shortCut[Math.max(0, upper - 1)], hi = shortCut[upper];
  const t = hi === lo ? 0 : (y - lo[0]) / (hi[0] - lo[0]);
  const offset = Math.acos(Math.cos(a)) / (Math.PI / 4);
  const col = Math.min(3, Math.floor(offset)), w = offset - col;
  return MathUtils.lerp(MathUtils.lerp(lo[1 + col], lo[2 + col], w),
    MathUtils.lerp(hi[1 + col], hi[2 + col], w), t);
};

// The socket is centred at the jaw joint, with +Z toward the face. The side
// and nape lengths vary independently of the crown so a bob can tuck under a hat.
export const sculptHair = (s: Sculpture, look: PreviewAppearance, skin: string, hairColor: string) => {
  const style = look.hair;
  const long = style === 'bob' || style === 'waves';
  const covered = look.santaHat || !['none', 'visor', 'headphones'].includes(look.hat);
  const curly = style === 'curls' && !covered;
  const swept = style === 'pixie' || style === 'side-part' || style === 'quiff';
  const base = new Color(hairColor), sheen = base.clone().lerp(new Color('#f3d4ab'), .09);
  const shadow = base.clone().multiplyScalar(.66), skinTone = new Color(skin);
  // The woman's original hair includes the scalp and ear silhouette.
  if (look.model === 'regular') {
    s.oval([0, .091, -.002], [.093, .112, .096], skin);
    const innerEar = '#' + new Color(skin).multiplyScalar(.73).getHexString();
    for (const side of [-1, 1]) {
      s.oval([side * .089, .085, .004], [.014, .025, .018], skin, [.12, 0, 0]);
      s.oval([side * .1005, .086, .006], [.003, .015, .010], innerEar);
    }
  }

  const hairline = (a: number) => {
    const front = Math.cos(a), side = Math.sin(a);
    if (long) {
      const part = .36;
      const fringe = .166 + .039 * Math.exp(-((side - part) ** 2) / .075) + .014 * side;
      const hem = (style === 'waves' ? -.068 : -.030) + .023 * side + .006 * Math.cos(6 * a);
      return MathUtils.lerp(hem, fringe, MathUtils.smoothstep(front, .53, .78));
    }
    const temples = .054 * Math.abs(side) ** 6 - .017 * Math.exp(-((front - .42) ** 2) / .018);
    const fringe = swept ? -.023 * Math.exp(-((side + .50) ** 2) / .07) + .020 * side : 0;
    const curls = curly ? .006 * Math.cos(a * 15) : 0;
    const fade = style === 'crop' ? .020 * (1 - Math.abs(front)) + .004 * Math.sin(14 * a + .6) * Math.max(front, 0) : 0;
    return .065 + .032 * front + .081 * Math.max(front, 0) ** 1.5 + temples + fringe + curls + fade;
  };

  const turns = style === 'bun' ? 15 : long ? 12 : style === 'crop' ? 19 : 11;
  const clipped = style === 'crop' || style === 'fade';
  const crown = covered ? .245 : curly || style === 'quiff' ? .273 : clipped ? .239 : .261;
  const surface = (a: number, t: number): { position: Point; tone: Color } => {
    const front = Math.cos(a), side = Math.sin(a);
    const edge = hairline(a), top = .121;
    const y = MathUtils.lerp(edge, crown, Math.sin(t * Math.PI / 2));
    if (clipped && !covered) {
      const topLength = MathUtils.smoothstep(t + .13 * front, .14, .64);
      const grain = .5 + .5 * Math.cos(a * 14 + t * 11 + .95 * Math.sin(6 * a + 4 * t));
      const lock = grain ** 2 * (.35 + .65 * (.5 + .5 * Math.sin(a * 3 - 19 * t)));
      const fade = style === 'fade';
      const blend = MathUtils.smoothstep(y + .022 * front, .124, .198);
      const cut = fade ? .001 + (.029 + .011 * front + .007 * lock) * blend
        : .004 + (.005 + .010 * lock * (1 - MathUtils.smoothstep(t, .70, .98))) * topLength;
      const clearance = .005 + .005 * (1 - front) / 2;
      const r = cropRadius(y, a) + (clearance + cut * .6) * Math.sqrt(1 - t);
      const tone = base.clone().multiplyScalar(.68 + .32 * grain);
      tone.lerp(skinTone, fade ? .92 * (1 - blend) ** 2 :
        .61 * (1 - MathUtils.smoothstep(t, .01, .40)) * (1 - .75 * Math.max(front, 0)));
      const height = y + cut * t;
      return { position: [r * side, fade ? MathUtils.lerp(height, .268, t ** 6) : height, .007 + r * front], tone };
    }
    const radial = y >= top ? Math.max(0, 1 - ((y - top) / (crown - top)) ** 2.45) ** .45 :
      long ? 1 - .12 * ((top - y) / (top - edge)) ** 2 : Math.sqrt(Math.max(.22, 1 - ((y - top) / .145) ** 2));
    const sweep = swept ? .87 * t + .25 * Math.sin(a + .2) * t : long ? .31 * t - .14 * Math.sin(t * 6.4) : .20 * t;
    const groove = Math.cos((a + sweep) * turns);
    let curl = 0;
    if (curly) {
      for (let row = 0; row < 6; row++) {
        const h = (t - (.02 + row * .175)) / .135;
        if (Math.abs(h) >= 1) continue;
        const count = 18 - 2 * row, u = a * count + row * 2.8 + .48 * Math.sin(3 * a + 7 * t);
        const lobe = Math.max(0, .5 + .5 * Math.cos(u - .65 * h)) * (1 - h * h);
        curl += .015 * lobe ** .8;
      }
    }
    const ridge = (long || swept ? .0045 : .002) * groove;
    const hairlineTaper = (!long || edge > .11) ? .93 + .07 * MathUtils.smoothstep(t, 0, .24) : 1;
    const volume = (covered ? 1 - .22 * MathUtils.smoothstep(y, .138, .195) : 1) * hairlineTaper;
    const xRadius = (long ? .114 : .111) + ridge;
    const zRadius = (front > 0 ? .139 : .140) + ridge;
    const x = radial * (xRadius * volume + curl) * side + (swept || long ? .006 : 0) * t;
    const z = .007 + radial * (zRadius * volume + curl) * front;
    const tone = base.clone().lerp(sheen, .08 + .21 * (.5 + .5 * groove) ** 2);
    if (curly) tone.lerp(sheen, curl * 8);
    tone.lerp(shadow, .22 * (1 - MathUtils.smoothstep(t, 0, .18)));
    return { position: [x, y + curl * t, z], tone };
  };

  const vertices: number[] = [], colors: number[] = [], indices: number[] = [];
  const segments = curly ? 72 : 48, rings = curly ? 21 : covered ? 9 : 13;
  for (let ring = -1; ring <= rings; ring++) {
    for (let segment = 0; segment <= segments; segment++) {
      const { position: [x, y, z], tone } = surface(segment * 2 * Math.PI / segments, Math.max(0, ring) / rings);
      // Turn under the very edge of the cut, including the inside of the bob.
      const taper = ring < 0 ? .74 : 1;
      vertices.push(x * taper, y + (ring < 0 ? .005 : 0), (z - .008) * taper + .008);
      if (ring < 0) tone.copy(shadow);
      colors.push(tone.r, tone.g, tone.b);
      if (ring === rings || segment === segments) continue;
      const start = (ring + 1) * (segments + 1) + segment, next = start + segments + 1;
      indices.push(start, start + 1, next, start + 1, next + 1, next);
    }
  }
  const cap = new BufferGeometry();
  cap.setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
  cap.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  cap.setIndex(indices);
  cap.computeVertexNormals();
  s.shape(cap, '#ffffff');
  cap.dispose();

  if (style === 'ponytail') {
    // The tie drops to the nape under a hat. Sweep a tapered, fluted lock
    // away from the back of the collar even when the head tilts to drink.
    const tie = covered ? .094 : .178;
    s.oval([0, tie, -.125], [.047, .041, .047], hairColor);
    s.oval([0, tie - .008, -.153], [.038, .034, .020], '#b98c57', [-.44, 0, 0]);
    const tail = new BufferGeometry();
    const coords: number[] = [], stitch: number[] = [], shades: number[] = [];
    const rings = 10, sides = 20;
    for (let j = 0; j <= rings; j++) {
      const t = j / rings;
      const radius = (.027 + .038 * Math.sin(Math.PI * t)) * (1 - t ** 2);
      for (let i = 0; i < sides; i++) {
        const a = i * Math.PI * 2 / sides;
        const ridge = .5 + .5 * Math.cos(a * 6 + t * 5);
        const r = radius * (.89 + .11 * ridge);
        coords.push(.041 * t * t + r * Math.sin(a), tie - .012 - (covered ? .177 : .247) * t,
          -.164 - .019 * Math.sin(t * Math.PI * 1.4) + .66 * r * Math.cos(a));
        base.clone().lerp(sheen, .30 * ridge).toArray(shades, shades.length);
        if (j === rings) continue;
        const k = j * sides + i, next = j * sides + (i + 1) % sides;
        stitch.push(k, k + sides, next);
        if (j < rings - 1) stitch.push(next, k + sides, next + sides);
      }
    }
    tail.setAttribute('position', new BufferAttribute(new Float32Array(coords), 3));
    tail.setAttribute('color', new BufferAttribute(new Float32Array(shades), 3));
    tail.setIndex(stitch);
    tail.computeVertexNormals();
    s.shape(tail, hairColor);
    tail.dispose();
    for (const side of [-1, 1]) s.curve([[side * .068, .177, .090], [side * .087, .122, .070],
      [side * .085, .083, .060], [side * .095, .041, .042]], .004, hairColor);
  } else if (style === 'bun') {
    const y = covered ? .088 : .219, z = covered ? -.125 : -.117;
    s.oval([0, y, z], [.062, .055, .055], hairColor, [-.4, 0, 0]);
    // The pinched centre and swept coils stay on the back of the head even under a brim.
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      const points: Point[] = [];
      for (let j = 0; j <= 14; j++) {
        const t = j / 14, r = Math.sin(t * 1.35);
        points.push([.061 * r * Math.cos(a + t * 2.2),
          y + .050 * r * Math.sin(a + t * 2.2), z - .056 * Math.cos(t * 1.35)]);
      }
      s.curve(points, .0018, '#' + base.clone().lerp(sheen, .20).getHexString(), false, 15);
    }
  } else if (swept && !covered) {
    // Overlapping tapered sections sweep away from the part, with the longer
    // fringe of the pixie reaching below the clipped sides.
    const clumps = new BufferGeometry(), coords: number[] = [], stitch: number[] = [];
    const ends = style === 'side-part' ? [-1.88, -1.34, -.88, -.47, -.07, .24, .73, 1.10, 1.59] :
      [-2.30, -1.79, -1.40, -1.10, -.80, -.52, -.24, .02, .26, .65, .98, 1.44, 1.9, 2.37];
    for (const end of ends) {
      const start = coords.length / 3, direction = end > .40 ? -1 : 1;
      const onFront = Math.max(0, Math.cos(end));
      for (let step = 0; step <= 12; step++) {
        const u = step / 12, t = .72 * (1 - u);
        const centre = style === 'side-part' ? MathUtils.lerp(end, .56, .88 * (1 - u) * onFront) :
          end + direction * (1 - u) * (.28 + .95 * onFront);
        const width = (.16 + onFront * .10) * (.02 + .98 * Math.sin(Math.PI * u) ** .56);
        for (let j = -2; j <= 2; j++) {
          const side = j / 2, angle = centre + side * width;
          const { position: [x, y, z] } = surface(angle, t);
          const bump = .008 * Math.sin(Math.PI * u) * (1 - side * side) - .0005;
          const fringe = (style === 'pixie' ? .020 : .004) * (.18 + .82 * onFront);
          const reach = bump - .003 * u ** 6;
          coords.push(x + Math.sin(angle) * reach, y + t * bump - fringe * u ** 7, z + Math.cos(angle) * reach);
          if (step < 12 && j < 2) {
            const k = start + step * 5 + j + 2;
            stitch.push(k, k + 5, k + 1, k + 1, k + 5, k + 6);
          }
        }
      }
    }
    clumps.setAttribute('position', new BufferAttribute(new Float32Array(coords), 3));
    clumps.setIndex(stitch);
    clumps.computeVertexNormals();
    s.shape(clumps, '#' + base.clone().lerp(sheen, .13).getHexString());
    clumps.dispose();
    if (style === 'side-part') {
      const part: Point[] = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 17, angle = .53 + .43 * t;
        const { position: [x, y, z] } = surface(angle, t);
        part.push([x * 1.019, y + t * .002, z * 1.019]);
      }
      s.curve(part, .00135, '#' + base.clone().lerp(skinTone, .31).getHexString(), false, 17);
    }
  }
};

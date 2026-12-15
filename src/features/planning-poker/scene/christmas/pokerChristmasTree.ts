import { BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight } from 'three';
import type { Point } from '../avatars/pokerPreviewAccessories';
import { Evergreen } from './pokerEvergreen';
import { contactShade, crimson, gold, ivory, spruce, Trimmings } from './pokerTrimmings';
import type { ChristmasClock } from './pokerChristmas';

const tau = Math.PI * 2;
const around = (angle: number, height: number, radius: number): Point =>
  [Math.sin(angle) * radius, height, Math.cos(angle) * radius];

const star = () => {
  const positions: number[] = [], tints: number[] = [];
  const rim = (i: number) => {
    const a = i * tau / 10, r = i % 2 ? .083 : .192;
    return [Math.sin(a) * r, Math.cos(a) * r, 0];
  };
  for (const side of [-1, 1]) for (let i = 0; i < 10; i++) {
    positions.push(0, 0, side * .073, ...rim(i + side), ...rim(i));
    const tint = new Color(i % 2 ? '#ffad22' : '#fff0a6');
    for (let j = 0; j < 3; j++) tints.push(tint.r, tint.g, tint.b);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(tints, 3));
  const topper = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  topper.name = 'Gilded star';
  topper.position.y = 2.32;
  return topper;
};

const present = (trim: Trimmings, x: number, z: number, w: number, height: number,
  turn: number, paper: string, ribbon: string) => {
  const pose: Point = [0, turn, 0], depth = w * .84;
  const offset = (dx: number, y: number): Point => [x + Math.cos(turn) * dx, y, z - Math.sin(turn) * dx];
  trim.box([x, height / 2, z], [w, height, depth], paper, pose);
  trim.box([x, height, z], [w + .012, .036, depth + .012], paper, pose);
  trim.box([x, height / 2 + .011, z], [w * .16, height + .021, depth + .016], ribbon, pose);
  trim.box([x, height / 2 + .012, z], [w + .016, height + .023, w * .16], ribbon, pose);
  for (const side of [-1, 1]) {
    trim.curve([offset(0, height + .03), offset(w * .27 * side, height + .036),
      offset(w * .23 * side, height + .17 * w + .03), offset(0, height + .03)], w * .035, ribbon);
  }
};

// Keep every parcel, lid and bow in one pickable mesh. A branch or a
// player between the camera and the gifts still blocks the click.
export const makePresents = (tabletop = false) => {
  const trim = new Trimmings();
  if (tabletop) {
    present(trim, 0, 0, .15, .102, .22, crimson, gold);
  } else {
    present(trim, -.64, .36, .44, .26, .31, crimson, gold);
    present(trim, -.37, .75, .31, .18, -.29, ivory, crimson);
    present(trim, -.02, .62, .33, .32, .08, spruce, gold);
    present(trim, .42, .57, .43, .23, -.25, '#b81030', ivory);
    present(trim, .67, .19, .29, .35, .17, gold, crimson);
    present(trim, .18, .9, .23, .14, .11, '#f0984a', '#9d1230');
  }
  const gifts = trim.finish(new MeshStandardMaterial({ vertexColors: true, roughness: .48, metalness: .08 }));
  gifts.name = tabletop ? 'Lounge present' : 'Presents under the tree';
  gifts.castShadow = tabletop;
  return gifts;
};

export const makeChristmasTree = (clock: ChristmasClock) => {
  const trim = new Trimmings();
  const fir = new Evergreen();
  const trunk = new CylinderGeometry(.059, .079, .72, 9);
  trim.shape(trunk, '#563421', [0, .36, 0]);
  trunk.dispose();
  trim.profile([[0, .007], [.88, .007], [.88, .011], [.24, .075], [0, .075]], '#8c102a', [0,0,0], [1,1,1]);
  trim.profile([[.81, .020], [.86, .015]], gold, [0,0,0], [1,1,1]);

  const radius = (y: number) => .044 + .73 * Math.max(0, (2.14 - y) / 1.68) ** .84;
  for (let layer = 0; layer < 13; layer++) {
    const y = .46 + layer * .134;
    const count = 17 - layer;
    for (let i = 0; i < count; i++) {
      const angle = i * tau / count + layer * 2.4 + fir.random() * .09;
      const length = radius(y) * (.91 + .16 * fir.random());
      fir.branch(y + (fir.random() - .5) * .086, length, angle, .038 + length * 3.96 / count);
    }
  }
  fir.addTo(trim);
  // Spiral two strands at different pitches. Droops in the fine gold braid
  // hang below the bulbs and run back between the branch tips.
  const braid: Point[] = [];
  for (let i = 0; i <= 160; i++) {
    const t = i / 160;
    const angle = t * tau * 4.4 - .65;
    const y = .50 + 1.52 * t - .045 * Math.cos(angle * 5);
    braid.push(around(angle, y, radius(y) * 1.04));
  }
  trim.curve(braid, .009, gold, false, 160);
  for (let i = 0; i < 164; i++) {
    const t = 1 - Math.sqrt(1 - i / 164);
    const angle = t * tau * 6.6;
    const y = .43 + t * 1.76 + Math.sin(angle * 3) * .026;
    trim.light(around(angle, y, radius(y) * 1.066 + .023), .022 + fir.random() * .011);
  }

  const ornaments = [crimson, gold, '#f6e8bd', '#b00e34', '#f38723', '#de2638', '#26b0a2'];
  for (let i = 0; i < 54; i++) {
    const t = 1 - Math.sqrt(1 - (i + .5) / 54);
    const y = .41 + t * 1.70;
    const angle = i * 2.39996;
    const r = (.049 + fir.random() * .032) * (1 - t * .27);
    const point = around(angle, y, radius(y) + r * .52);
    trim.bauble(point, r, ornaments[i % ornaments.length]);
  }
  for (let i = 0; i < 11; i++) {
    const y = .39 + i * .128, angle = i * 2.4 - .58;
    trim.cane(around(angle, y, radius(y) + .064), .25 - .036 * i / 11, [0, angle, -.33]);
  }
  trim.light([0, 2.32, .075], .068, '#ffcf57');

  const tree = trim.assemble('Christmas tree and presents', clock);
  const presents = makePresents();
  tree.add(presents, star(), contactShade([[0,0,1.12,1.1], [-.64,.36,.40,.35], [-.37,.75,.32,.26],
    [.42,.57,.4,.35], [.67,.19,.28,.27], [.18,.9,.24,.21]]));
  // One local pool of amber light tints the gifts, floor and nearby wallpaper.
  const light = new PointLight(0xffb058, 1.12, 2.75, 2);
  light.position.set(-.14, 1.24, 1.03);
  tree.add(light);
  return { tree, presents, light };
};

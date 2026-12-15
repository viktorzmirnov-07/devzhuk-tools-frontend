import { ExtrudeGeometry, Group, Shape, Vector3 } from 'three';
import type { Point } from '../avatars/pokerPreviewAccessories';
import { releaseMeshes } from '../materials/pokerMaterials';
import { Evergreen } from './pokerEvergreen';
import { crimson, gold, ivory, spruce, Trimmings } from './pokerTrimmings';
import type { ChristmasClock } from './pokerChristmas';

const garland = (trim: Trimmings, at: Point, width: number, count: number, drop: number, size: number, endBows = true) => {
  const [x, y, z] = at;
  const fir = new Evergreen();
  const span = width / count;
  const wire: Point[] = [];
  const point = (t: number): Point => {
    const f = t % 1;
    return [x + span * (t - count / 2), y - 4 * drop * f * (1 - f), z];
  };
  const steps = Math.ceil(span / size * 1.75) * count;
  for (let i = 0; i < steps; i++) {
    const t = count * i / steps;
    const centre = new Vector3(...point(t));
    const tangent = new Vector3(span, 4 * drop * (2 * (t % 1) - 1), 0).normalize();
    fir.swag(centre, tangent, size);
    if (i % 2 === 0) trim.light([centre.x, centre.y - size * .23, z + size * .99], size * .32);
  }
  fir.addTo(trim);
  for (let i = 0; i <= count * 12; i++) wire.push(point(i / 12));
  trim.curve(wire, size * .36, '#093827', false, count * 12);
  for (let i = 0; i <= count; i++) {
    const [cx, cy] = point(i);
    if (endBows || (i !== 0 && i !== count)) trim.bow([cx, cy, z + size * 1.04], size * 1.55);
    if (i === count) continue;
    for (const j of [.22,.5,.78]) {
      const [bx, by] = point(i + j);
      const length = j === .5 ? 1.45 : 1.11;
      trim.bauble([bx, by - size * length, z + size * .43], size * .63, j === .5 ? gold : crimson);
    }
  }
};

const wreath = (trim: Trimmings, x: number, y: number, radius: number) => {
  const fir = new Evergreen();
  const wire: Point[] = [];
  for (let i = 0; i < 56; i++) {
    const angle = Math.PI * 2 * i / 56;
    const dx = Math.sin(angle), dy = Math.cos(angle);
    const centre = new Vector3(x + dx * radius, y + dy * radius, .084);
    fir.swag(centre, new Vector3(dy, -dx, 0), radius * .29);
    if (i % 2 === 0) {
      wire.push(centre.toArray());
      const r = radius * (i % 4 === 0 ? .88 : 1.07);
      trim.light([x + dx * r, y + dy * r, .084 + radius * .25], radius * .062, '#ffc35a');
    }
    if (i % 7 === 0) trim.bauble([centre.x, centre.y, .084 + radius * .24], radius * .16, i % 14 ? gold : crimson);
    if (i % 7 === 3) {
      for (const side of [-1, 0, 1]) trim.bead([centre.x + side * radius * .094,
        centre.y + (side === 0 ? .08 : -.037) * radius, .084 + radius * .23], radius * .079, crimson);
    }
  }
  trim.curve(wire, radius * .16, '#115536', true);
  fir.addTo(trim);
  trim.bow([x, y - radius, .09 + radius * .38], radius * .57);
};

const stocking = (trim: Trimmings, x: number, y: number, z: number, colour: string) => {
  trim.curve([[x - .05, y - .09, z], [x, y, z], [x + .05, y - .09, z]], .015, gold);
  trim.oval([x, y - .275, z], [.128,.224,.065], colour, [0,0,-.14]);
  trim.oval([x + .064, y - .46, z], [.20,.108,.083], colour, [0,0,.04]);
  trim.oval([x + .205, y - .452, z], [.078,.098,.08], ivory);
  trim.oval([x - .068, y - .445, z], [.071,.093,.078], ivory);
  trim.box([x + .024, y - .112, z], [.29,.116,.16], ivory, [0,0,-.11]);
  for (let i = 0; i < 3; i++)
    trim.box([x, y - .273, z + .065], [.138,.014,.009], ivory, [0,0,i * Math.PI / 3]);
};

export const makeWindowGarland = (clock: ChristmasClock, preview: boolean) => {
  // Coordinates are relative to the actual window pane in both lounge layouts.
  const trim = new Trimmings();
  garland(trim, [0, -1.04, .44], 3.92, preview ? 4 : 3, .13, .093, !preview);
  garland(trim, [-3.56, -.99, .61], 2.45, 2, .085, .074);
  garland(trim, [0, .97, .35], 3.92, 2, .145, .088);
  for (let i = -1; i <= 1; i++) stocking(trim, -3.59 + i * .72, -1.1, .68, i ? crimson : spruce);
  return trim.assemble('Library garlands and stockings', clock);
};

const pendant = (trim: Trimmings, x: number, y: number, drop: number, r: number) => {
  trim.box([x,y - drop/2,.105], [.009,drop,.009], gold);
  const centre = y - drop - r;
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3, dx = Math.sin(angle), dy = Math.cos(angle);
    trim.box([x + dx*r/2,centre + dy*r/2,.108], [.018,r,.016], ivory, [0,0,-angle]);
    for (const side of [-1, 1]) {
      trim.box([x + (dx*.68 + side*dy*.14)*r,centre + (dy*.68 - side*dx*.14)*r,.11],
        [.017,r*.40,.017], gold, [0,0,-angle - side*.78]);
    }
  }
  trim.bead([x,centre,.11], .032, crimson);
  trim.light([x,centre,.144], .033, '#ffb832');
};

// Extra seats move the side walls away from the fixed shelves and window.
// Fill the new space with repeating strands rather than stretching the ornaments.
export const makeLibraryLights = (clock: ChristmasClock) => {
  const lights = new Group();
  let width = 0;
  const fit = (halfWidth: number) => {
    if (width === halfWidth) return;
    width = halfWidth;
    releaseMeshes(lights);
    lights.clear();
    const trim = new Trimmings();
    for (const side of [-1,1]) {
      const start = side < 0 ? 2.94 : 2.19;
      const span = halfWidth - start - .55;
      const count = Math.max(1, Math.round(span / 1.55));
      const steps = count * 16;
      const wire: Point[] = [];
      for (let i = 0; i <= steps; i++) {
        const x = side * (start + span * i / steps);
        const y = 2.77 - Math.abs(Math.sin(i * Math.PI / 16)) * .19;
        wire.push([x,y,.10]);
        if (i % 16 === 0) trim.bow([x,y,.14], .107);
        else trim.light([x,y,.115], .025);
        // Leave the bay directly above the star clear.
        if (i % 16 === 8 && (side < 0 || i < steps - 8))
          pendant(trim, x, y, i % 32 === 8 ? .35 : .19, .17);
      }
      trim.curve(wire, .012, '#4a4a22', false, steps);
    }
    lights.add(trim.assemble('Hanging snowflakes', clock));
  };
  return { lights, fit };
};

export const makeGingerbreadHouse = (clock: ChristmasClock) => {
  const trim = new Trimmings();
  const biscuit = '#bd6432', chocolate = '#70331c', icing = '#fff2dc';
  const gable = new Shape();
  gable.moveTo(-.20, .02); gable.lineTo(.20, .02);
  gable.lineTo(.20, .245); gable.lineTo(0, .416); gable.lineTo(-.20, .245);
  const cookie = new ExtrudeGeometry(gable, { depth: .33, bevelEnabled: false });
  trim.shape(cookie, biscuit, [0,0,-.165]);
  cookie.dispose();
  trim.box([0,.013,0], [.51,.026,.456], icing);
  trim.box([0,.108,.17], [.097,.172,.022], chocolate);
  trim.bead([.029,.1,.185], .011, gold);
  trim.bead([0,.3,.168], .041, icing);
  trim.bead([0,.3,.186], .032, crimson);
  trim.box([.133,.388,-.085], [.078,.155,.077], chocolate);
  trim.box([.133,.467,-.085], [.092,.032,.088], icing);
  const sweets = [crimson, gold, spruce];
  for (const sign of [-1, 1]) {
    const slope: Point = [0, 0, -sign * .70];
    trim.box([sign * .115,.332,0], [.323,.044,.41], chocolate, slope);
    trim.box([sign * .116,.358,0], [.339,.03,.43], icing, slope);
    const x = sign * .131;
    trim.box([x,.146,.173], [.083,.103,.017], icing);
    for (const row of [-1,1]) for (const col of [-1,1]) {
      trim.box([x + col * .019,.146 + row * .022,.183], [.029,.034,.004], gold);
      trim.light([x + col * .019,.146 + row * .022,.19], .019, '#ffa027');
    }
    for (let i = 0; i < 9; i++) {
      trim.bead([sign * .197, .036 + i * .026, .167], .019, i % 2 ? crimson : icing);
      trim.bead([sign * .242, .247, -.187 + i * .047], .026, icing);
      if (i % 2 === 0) trim.bead([sign * .166,.331,-.18 + i * .045], .022, sweets[i % 3]);
    }
  }
  for (let i = 0; i < 8; i++) trim.bead([0,.474,-.18 + i * .052], .026, sweets[i % 3]);
  const house = trim.assemble('Gingerbread house', clock);
  // The refrigerator target is fixed to the cabinet, clear of the opening door.
  house.position.set(0, .685, -.36);
  house.rotation.y = -.67;
  return house;
};

export const makeWallGarland = (wall: 'coffee' | 'banquette' | 'entry', clock: ChristmasClock) => {
  const trim = new Trimmings();
  if (wall === 'coffee') {
    garland(trim, [-.19, 2.82, .117], 6.02, 3, .25, .10);
    wreath(trim, -.64, 1.95, .36);
  } else if (wall === 'banquette') {
    garland(trim, [0, 2.82, .117], 6.46, 3, .24, .10);
    trim.box([2.52, 1.84, .055], [1.08,.10,.11], '#764231');
    for (const x of [2.24, 2.8]) {
      trim.bead([x,1.84,.119], .031, gold);
      stocking(trim, x, 1.84, .115, x < 2.5 ? crimson : spruce);
    }
  } else {
    garland(trim, [0, 2.85, .15], 8.04, 4, .20, .10);
    wreath(trim, -3.18, 1.72, .46);
  }
  return trim.assemble('Evergreen swag and wreath', clock);
};

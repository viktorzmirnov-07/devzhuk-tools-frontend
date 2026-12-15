import {
  BoxGeometry, BufferAttribute, CanvasTexture, Color, DoubleSide, Group, InstancedBufferAttribute, InstancedMesh, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace, Vector3,
} from 'three';
import type { BufferGeometry, Camera, Scene } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildPokerLounge } from './pokerPreviewLounge';
import { floorHeight } from './pokerFurniture';
import { clubParquet, createJoineryMaterial, createWallPlaster, paintBanquette, roomFinish } from './pokerInteriorSurfaces';
import { addPokerKitchen } from './pokerKitchen';
import { makeSoundstage } from './pokerSoundstage';
import { loungeWindow, plasterWithWindow } from './pokerWindowExterior';
import { createArcadeArt } from '../props/pokerWallArt';
import { scoreboardZ } from '../props/pokerScoreboardCase';
import { alcoveHalfWidth, alcoveHeight, alcoveWall, makePokerCabinet } from './pokerCabinet';

const paintedTexture = (width: number, height: number, paint: (context: CanvasRenderingContext2D) => void) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to draw the poker room');
  paint(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
};

export const roomHalfDepth = 3.55;
export const arcadePrintWidth = .55;
export const arcadePrintHeight = .6875;
const minRoomHalfWidth = 4.4;
export const roomCeilingY = floorHeight + 3.05;
export const pendantRailY = roomCeilingY - .09;
export const daylightShadowLayer = 1;
export const roomHalfWidth = (table: number) => Math.max(minRoomHalfWidth, table + 2.45);

export type PlaceBox = (color: string, x: number, y: number, z: number, width: number, height: number, depth: number,
  finish?: keyof typeof roomFinish) => number;

// One instance batch per wall lets the camera cut away furniture with its supporting wall.
const makeJoinery = (parent: Group, build: (box: PlaceBox) => void, surface: MeshStandardMaterial) => {
  const pieces: Parameters<PlaceBox>[] = [];
  build((...piece) => pieces.push(piece) - 1);
  const geometry = new BoxGeometry();
  geometry.setAttribute('finishIndex', new InstancedBufferAttribute(
    Float32Array.from(pieces, piece => roomFinish[piece[7] ?? 'wood']), 1));
  const mesh = new InstancedMesh(geometry, surface, pieces.length);
  const pose = new Object3D(), tint = new Color();
  pieces.forEach(([color, x, y, z, width, height, depth], i) => {
    pose.position.set(x, y, z);
    pose.scale.set(width, height, depth);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
    mesh.setColorAt(i, tint.set(color));
  });
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
};

// The three prints share one draw. Separate ray targets include the brass and walnut edges.
const hangArcade = (gallery: Group) => {
  const rail = new Group();
  rail.position.y = 1.69;
  gallery.add(rail);
  const { texture, setBoard } = createArcadeArt();
  const print = new MeshStandardMaterial({ map: texture, roughness: .8, emissiveMap: texture, emissive: '#fff', emissiveIntensity: .22 });
  const frame = new PlaneGeometry(.62, .76);
  const target = new MeshBasicMaterial({ visible: false });
  const sheets: PlaneGeometry[] = [];
  const hang = (i: number, title: string) => {
    const x = (i - 1) * .68;
    const pick = new Mesh(frame, target);
    pick.name = title;
    pick.position.set(x, 0, .091);
    rail.add(pick);
    const face = new PlaneGeometry(arcadePrintWidth, arcadePrintHeight);
    const uv = face.attributes.uv;
    for (let n = 0; n < uv.count; n++) uv.setX(n, (uv.getX(n) + i) / 3);
    sheets.push(face.translate(x, 0, .089));
    return pick;
  };
  const frames = { blocks: hang(0, 'Brass Blocks'), snake: hang(1, 'Snake'), 'tic-tac-toe': hang(2, 'Tic-tac-toe') };
  const prints = new Mesh(mergeGeometries(sheets)!, print);
  prints.receiveShadow = true;
  prints.name = 'Arcade posters';
  rail.add(prints);
  for (const sheet of sheets) sheet.dispose();
  const mount = (box: PlaceBox) => {
    for (const { position: { x } } of Object.values(frames)) {
      box('#562a1a', x, 0, .031, .62, .76, .055);
      box('#e3ad59', x, 0, .063, .605, .745, .012, 'hardware');
      box('#884529', x, 0, .072, .591, .731, .014);
      box('#d7a353', x, 0, .082, .566, .706, .01, 'hardware');
    }
  };
  return { rail, frames, mount, setBoard };
};

const buildCredenza = (box: PlaceBox) => {
  // A low credenza with recessed plinth, drawer fronts and slim brass pulls.
  box('#36221b', 0, .055, .21, 1.90, .11, .32);
  box('#58301f', 0, .43, .235, 2.04, .65, .39);
  box('#804b30', 0, .773, .245, 2.09, .038, .43);
  box('#cf944e', 0, .751, .455, 2.05, .009, .01, 'hardware');
  for (const x of [-.75, -.25, .25, .75]) {
    box('#73402c', x, .43, .438, .485, .60, .025);
    box('#dda359', x, .59, .459, .12, .012, .024, 'hardware');
  }
  // Stacked cloth-bound books share the same draw as the credenza.
  ['#406566', '#b38453', '#874433'].forEach((cover, i) => {
    const x = .65 - i * .023, y = .816 + i * .048, w = .38 - i * .036;
    box(cover, x, y, .26, w, .048, .23, 'linen');
    box('#e0ceb1', x, y, .376, w - .015, .034, .003, 'mount');
    box(cover, x - w / 2 + .016, y, .38, .032, .046, .01, 'linen');
  });
};

// Two bowed fabric panels meet at a pinched seam. Concentrate vertices at the
// edges to round the corners and gather the cloth without a separate piping mesh.
const throwPillows = () => {
  const panels = [-1, 1].map(side => {
    const front = new PlaneGeometry(2, 2, 8, 8);
    const position = front.attributes.position;
    const colors = new Float32Array(position.count * 3);
    const cloth = new Color(side < 0 ? '#247369' : '#d69c47');
    for (let i = 0; i < position.count; i++) {
      const x = Math.sin(position.getX(i) * Math.PI / 2);
      const y = Math.sin(position.getY(i) * Math.PI / 2);
      const loft = Math.sqrt((1 - x * x) * (1 - y * y));
      const gather = Math.cos(9 * x + side * y) * y ** 4 + Math.sin(9 * y) * x ** 4;
      position.setXYZ(i, x * (.192 - .017 * y ** 8), y * (.17 - .018 * x ** 8),
        loft * (.102 + .026 * gather));
      const shade = loft === 0 ? .52 : .86 + .14 * loft + .09 * gather;
      colors.set([cloth.r * shade, cloth.g * shade, cloth.b * shade], i * 3);
    }
    front.setAttribute('color', new BufferAttribute(colors, 3));
    front.computeVertexNormals();
    const back = front.clone().rotateY(Math.PI);
    const pillow = mergeGeometries([front, back])!;
    front.dispose(); back.dispose();
    pillow.rotateZ(side * .10).rotateX(side < 0 ? -.38 : -.26);
    pillow.computeBoundingBox();
    // Sink the edges slightly into the seat and backrest.
    const { min } = pillow.boundingBox!;
    return pillow.translate(side * 1.15, .464 - min.y, .274 - min.z);
  });
  const pair = new Mesh(mergeGeometries(panels)!, new MeshStandardMaterial({ vertexColors: true, roughness: .96 }));
  pair.name = 'Banquette throw pillows';
  pair.receiveShadow = true;
  // Keep the original fabric surfaces for picking. A flat hit box would either
  // miss the curved faces from the side or catch clicks on the seat.
  const invisible = new MeshBasicMaterial({ visible: false });
  const [left, right] = panels.map(panel => {
    panel.computeBoundingBox();
    const center = panel.boundingBox!.getCenter(new Vector3());
    const target = new Mesh(panel.center(), invisible);
    target.position.copy(center);
    pair.add(target);
    return target;
  });
  return { pair, left, right };
};

const banquetteGeometry = () => {
  // Round the seat pads while keeping them in the same draw as the slatted panel.
  const section = (part: BufferGeometry, u: number, v: number, width: number) => {
    const uv = part.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, u + .006 + uv.getX(i) * (width - .012), v + .006 + uv.getY(i) * .488);
    }
    return part;
  };
  const slats = section(new BoxGeometry(3.08, 1.85, .08).toNonIndexed(), 0, .5, 1).translate(0, .925, .13);
  const back = section(new RoundedBoxGeometry(.549, .47, .11, 1, .035), 0, 0, .5);
  const seat = section(new RoundedBoxGeometry(.549, .092, .56, 1, .026), .5, 0, .5);
  const parts = [slats];
  for (let i = -2; i <= 2; i++) {
    parts.push(back.clone().translate(i * .55, .706, .225), seat.clone().translate(i * .55, .428, .45));
  }
  const geometry = mergeGeometries(parts)!;
  for (const piece of [...parts, back, seat]) piece.dispose();
  return geometry;
};

const banquetteTrim = (box: PlaceBox) => {
  for (const x of [-1.565, 1.565]) box('#633523', x, .925, .09, .05, 1.85, .18);
  box('#804932', 0, 1.865, .10, 3.20, .035, .21);
  box('#cf9950', 0, 1.852, .206, 3.17, .01, .005, 'hardware');
  box('#40231a', 0, .19, .41, 2.89, .38, .55);
  box('#683825', 0, .371, .42, 2.94, .045, .59);
  for (const x of [-1.42, 1.42]) {
    box('#633624', x, .49, .43, .087, .255, .55);
    box('#914d2c', x, .625, .43, .10, .035, .57);
  }
};

const buildEntry = (box: PlaceBox) => {
  const walnut = '#603323', rail = '#925634', glass = '#77918a';
  box('#3c3630', 0, 1.20, .065, 2.65, 2.40, .12);
  for (const side of [-1, 1]) {
    const door = side * .447, sidelight = side * 1.115;
    box(walnut, door, 1.018, .115, .876, 2.036, .07);
    box('#3a211b', door, .61, .159, .65, .86, .023);
    box('#73412b', door, .61, .174, .59, .80, .016);
    box(glass, door, 1.53, .16, .65, .68, .028, 'glass');
    // Mitered beads catch the light around the frosted pane and raised lower panel.
    for (const [y, h] of [[1.53, .68], [.61, .86]]) {
      for (const edge of [-1, 1]) {
        box('#bc8749', door + edge * .334, y, .179, .018, h + .032, .021, 'hardware');
        box('#bc8749', door, y + edge * (h / 2 + .008), .179, .65, .016, .021, 'hardware');
      }
    }
    box(rail, door, 1.53, .18, .021, .69, .026);
    box('#92713f', side * .103, 1.005, .17, .051, .25, .015, 'hardware');
    box('#c8ac76', side * .103, .99, .205, .027, .20, .043, 'hardware');
    box(glass, sidelight, 1.18, .116, .35, 2.30, .034, 'glass');
    box(rail, sidelight, .86, .14, .36, .043, .05);
    box(rail, sidelight, 2.07, .14, .36, .045, .05);
    box(rail, side * .92, 1.19, .145, .061, 2.38, .079);
    box(rail, side * 1.32, 1.19, .13, .069, 2.38, .11);
  }
  box(glass, 0, 2.21, .13, 1.78, .274, .035, 'glass');
  box(rail, 0, 2.21, .16, .032, .277, .05);
  for (const side of [-1, 1]) {
    box('#b59867', side * .447, 2.21, .161, .019, .27, .025, 'hardware');
    box('#cbb285', side * .447, 2.21, .174, .079, .079, .016, 'hardware');
    box('#63523b', side * .447, 2.21, .186, .046, .046, .009);
  }
  box(rail, 0, 2.055, .148, 1.82, .046, .075);
  box(rail, 0, 2.39, .143, 2.72, .057, .12);
};

export const makePokerEnvironment = (scene: Scene, invalidate: () => void) => {
  const parquet = clubParquet(invalidate);
  const floor = new Mesh(new PlaneGeometry(1, 1), parquet.material);
  floor.name = 'Parquet floor';
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = floorHeight;
  floor.receiveShadow = true;
  scene.add(floor);

  const wallMaterial = createWallPlaster(invalidate);
  const joineryMaterial = createJoineryMaterial(invalidate);
  const joinery = (parent: Group, build: (box: PlaceBox) => void) => makeJoinery(parent, build, joineryMaterial);
  const mapPlaster = (face: Mesh) => {
    const { position, uv } = face.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, (face.position.x + position.getX(i) * face.scale.x) / 1.35,
        position.getY(i) * face.scale.y / 1.35);
    }
    uv.needsUpdate = true;
  };
  const trimBatches: ReturnType<typeof joinery>[] = [];
  const furnishingBatches: InstancedMesh[] = [];
  const height = roomCeilingY - floorHeight;
  const libraryScale = .70, libraryBase = .45;

  const wall = (name: string, turn: number) => {
    const group = new Group();
    group.name = name;
    group.position.y = floorHeight;
    group.rotation.y = turn;
    scene.add(group);
    const face = new Mesh<BufferGeometry>(new PlaneGeometry(1, 1), wallMaterial);
    face.receiveShadow = true;
    face.position.y = height / 2;
    group.add(face);
    return { group, face, normalX: Math.sin(turn), normalZ: Math.cos(turn) };
  };
  const north = wall('Library wall', 0), south = wall('Entry wall', Math.PI);
  const west = wall('Coffee wall', Math.PI / 2), east = wall('Banquette wall', -Math.PI / 2);
  const walls = [north, south, east, west];
  north.group.position.z = -roomHalfDepth;
  south.group.position.z = roomHalfDepth;
  const { kitchen, lightSwitch, fridge, setSwitchOff: setRockerOff } = addPokerKitchen(west.group, joineryMaterial.map!);
  const gallery = new Group();
  gallery.name = 'Arcade gallery';
  south.group.add(gallery);
  const arcade = hangArcade(gallery);
  furnishingBatches.push(joinery(arcade.rail, arcade.mount), joinery(gallery, buildCredenza));
  // Both sides share the slats, upholstery geometry and the pillows' curved hit surfaces.
  const benchGeometry = banquetteGeometry();
  const pillows = throwPillows();
  const bench = (leather: 'claret' | 'teal') => {
    const group = new Group();
    group.name = leather === 'claret' ? 'Slatted banquette' : 'Teal banquette';
    const map = paintedTexture(512, 512, ctx => paintBanquette(ctx, leather));
    map.anisotropy = 4;
    const panel = new Mesh(benchGeometry, new MeshStandardMaterial({ map, roughness: .53 }));
    panel.receiveShadow = true;
    group.add(panel);
    furnishingBatches.push(joinery(group, banquetteTrim));
    if (leather === 'claret') {
      group.add(pillows.pair);
      return { group, left: pillows.left, right: pillows.right };
    }
    // Reverse the fabric colors, keeping the interactive targets in screen order.
    const pair = pillows.pair.clone(false);
    pair.scale.x = -1;
    const left = pillows.right.clone(), right = pillows.left.clone();
    pair.add(left, right);
    group.add(pair);
    return { group, left, right };
  };
  east.face.geometry.dispose();
  east.face.geometry = alcoveWall(roomHalfDepth, height);
  const cabinet = makePokerCabinet(east.group, bench('claret'), bench('teal'), joinery);
  // Two full-height wall flats ride on a backstage track. The doors, their
  // surrounding plaster and all woodwork move together into the side pockets.
  const openingHalf = 2.12;
  const flats = [-1, 1].map(sign => {
    const panel = new Group();
    panel.name = sign < 0 ? 'Entry flat left' : 'Entry flat right';
    south.group.add(panel);
    const face = new Mesh(new PlaneGeometry(openingHalf, height), wallMaterial);
    face.position.set(sign * openingHalf / 2, height / 2, 0);
    mapPlaster(face);
    panel.add(face);
    const flank = new Mesh(new PlaneGeometry(1, 1), wallMaterial);
    face.receiveShadow = flank.receiveShadow = true;
    flank.position.y = height / 2;
    south.group.add(flank);
    return { sign, panel, flank };
  });
  south.face.removeFromParent();
  south.face.geometry.dispose();

  // Cut any continuous transoms and molding on exactly the same seams as the flats.
  const section = (box: PlaceBox, left: number, right: number): PlaceBox => {
    return (color, x, y, z, w, h, d, finish) => {
      const a = Math.max(x - w / 2, left), b = Math.min(x + w / 2, right);
      return b > a ? box(color, (a + b) / 2, y, z, b - a, h, d, finish) : -1;
    };
  };
  for (const { sign, panel } of flats) {
    const edge = sign * openingHalf;
    furnishingBatches.push(joinery(panel, box => buildEntry(section(box, Math.min(0, edge), Math.max(0, edge)))));
  }
  let stage: ReturnType<typeof makeSoundstage> | undefined;
  let from = 0, to = 0, started = 0, lastTravel = -1;
  const travelMs = 2050;
  const ease = (x: number) => x * x * (3 - 2 * x);
  const progressAt = (now: number) => {
    return from + (to - from) * Math.min(1, Math.max(0, (now - started) / (Math.abs(to - from) * travelMs || 1)));
  };
  const setBackstageOpen = (open: boolean, now: number, immediate = false) => {
    const goal = open ? 1 : 0;
    if (open && !stage) {
      stage = makeSoundstage(south.group, openingHalf);
      stage.group.visible = false;
    }
    if (goal !== to || immediate) {
      from = immediate ? goal : progressAt(now);
      to = goal;
      started = now;
    }
  };

  const libraryFurnishings = new Group();
  libraryFurnishings.scale.setScalar(libraryScale);
  libraryFurnishings.position.set(0, libraryBase, -loungeWindow.z * libraryScale);
  const lounge = buildPokerLounge(libraryFurnishings, invalidate, 'wallFurnishings');
  lounge.windowFrame?.scale(libraryScale, libraryScale, libraryScale)
    .translate(0, libraryBase - height / 2, -loungeWindow.z * libraryScale - roomHalfDepth);
  north.group.add(libraryFurnishings);
  // Cutting away a wall must not change the light count and force Three to
  // compile a different lighting program for every material in the room.
  scene.attach(lounge.lampGlow);

  const ceiling = new Group();
  ceiling.name = 'Coffered ceiling';
  scene.add(ceiling);
  const lid = new Mesh(new PlaneGeometry(1, 1), new MeshStandardMaterial({
    map: wallMaterial.bumpMap, color: '#c7ad88', roughness: .94, emissive: '#776047', emissiveIntensity: .12,
  }));
  lid.position.y = roomCeilingY;
  lid.receiveShadow = true;
  lid.rotation.x = Math.PI / 2;
  ceiling.add(lid);

  // The cutaway camera hides walls and the roof. Keep their shadow geometry
  // separate so orbiting outside never admits sunlight through a solid wall.
  const shell = new Mesh<BufferGeometry>(new PlaneGeometry(), new MeshStandardMaterial({ side: DoubleSide }));
  shell.name = 'Daylight shell';
  shell.layers.set(daylightShadowLayer);
  shell.castShadow = true;
  shell.position.y = floorHeight + height / 2;
  scene.add(shell);
  let halfWidth = 0;
  const setHalfWidth = (tableHalfWidth: number) => {
    // End chairs, a walking aisle and the banquette all share this clearance.
    const next = roomHalfWidth(tableHalfWidth);
    if (next === halfWidth) return;
    halfWidth = next;
    east.group.position.x = halfWidth;
    west.group.position.x = -halfWidth;
    gallery.position.x = (halfWidth + openingHalf) / 2;
    for (const { sign, flank } of flats) {
      flank.scale.set(halfWidth - openingHalf, height, 1);
      flank.position.x = sign * (halfWidth + openingHalf) / 2;
      mapPlaster(flank);
    }
    const width = 2 * halfWidth, depth = 2 * roomHalfDepth;
    floor.scale.set(width, depth, 1);
    lid.scale.set(width + .02, depth + .02, 1);
    mapPlaster(lid);
    parquet.fit(width, depth);
    for (const batch of trimBatches) {
      batch.removeFromParent();
      batch.dispose();
      batch.geometry.dispose();
    }
    trimBatches.length = 0;

    for (const side of walls) {
      const longWall = side === north || side === south;
      const length = longWall ? width : depth;
      if (side === north) {
        side.face.geometry.dispose();
        side.face.geometry = plasterWithWindow(length, height, height / 2 - libraryBase, libraryScale);
        // All direct outdoor light comes from the north. Use the actual window
        // opening, and overlap the corners slightly to avoid bright seams.
        const parts = [
          side.face.geometry.clone().translate(0, 0, -roomHalfDepth),
          new PlaneGeometry(width + .04, depth + .04).rotateX(-Math.PI / 2).translate(0, height / 2, 0),
          ...[-1, 1].map(sign => new PlaneGeometry(depth + .04, height + .04)
            .rotateY(Math.PI / 2).translate(sign * halfWidth, 0, 0)),
        ];
        if (lounge.windowFrame) parts.push(lounge.windowFrame.clone());
        shell.geometry.dispose();
        shell.geometry = mergeGeometries(parts)!;
        for (const part of parts) part.dispose();
      } else if (side === west) side.face.scale.set(length, height, 1);
      if (side !== south) mapPlaster(side.face);
      const trim = (box: PlaceBox) => {
        const course = (color: string, y: number, z: number, h: number, d: number, finish: 'wood' | 'hardware' = 'wood') => {
          const inset = longWall ? 0 : z + d / 2;
          box(color, 0, y, z, length - 2 * inset, h, d, finish);
        };
        course('#3c241b', .425, .018, .85, .034);
        const bays = Math.round(length / .58), bay = length / bays;
        for (let i = 0; i < bays; i++) {
          const center = bay * (i + .5) - length / 2;
          box('#874d2d', center, .46, .040, bay - .085, .58, .012);
          box('#633524', center, .46, .051, bay - .105, .55, .014);
        }
        for (let i = 1; i < bays; i++) {
          box('#70432b', length * (i / bays - .5), .45, .047, .031, .77, .025);
        }
        course('#381f17', .055, .051, .110, .060);
        course('#81472a', .85, .048, .051, .085);
        course('#d69e55', .85, .091, .011, .004, 'hardware');
        course('#4e2c20', height - .107, .025, .062, .060);
        course('#cb914b', height - .091, .057, .013, .008, 'hardware');
        course('#7e492e', height - .064, .042, .04, .088);
        course('#583120', height - .025, .053, .05, .115);
      };
      if (side === south) {
        for (const { sign, panel } of flats) {
          const seam = sign * openingHalf, edge = sign * halfWidth;
          trimBatches.push(joinery(panel, box => trim(section(box, Math.min(seam, 0), Math.max(seam, 0)))));
          trimBatches.push(joinery(side.group, box => trim(section(box, Math.min(edge, seam), Math.max(edge, seam)))));
        }
      } else if (side === east) {
        trimBatches.push(joinery(side.group, box => {
          const left = section(box, -roomHalfDepth, -alcoveHalfWidth);
          const right = section(box, alcoveHalfWidth, roomHalfDepth);
          trim((color, x, y, z, w, h, d, finish) => {
            if (y > alcoveHeight) return box(color, x, y, z, w, h, d, finish);
            left(color, x, y, z, w, h, d, finish);
            return right(color, x, y, z, w, h, d, finish);
          });
        }));
      } else trimBatches.push(joinery(side.group, trim));
    }
    trimBatches.push(joinery(ceiling, box => {
      const bays = Math.round(width / 2.25);
      for (let i = 1; i < bays; i++) {
        const x = width * (i / bays - .5);
        box('#874a2c', x, roomCeilingY - .020, 0, .13, .040, depth);
        box('#5a3223', x, roomCeilingY - .057, 0, .083, .042, depth);
      }
      for (const z of [scoreboardZ, -scoreboardZ]) {
        box('#874a2c', 0, roomCeilingY - .022, z, width, .040, .13);
        box('#5a3223', 0, roomCeilingY - .059, z, width, .042, .083);
      }
      // Continuous centre rail supports the pendants even as the table extends.
      box('#79452c', 0, roomCeilingY - .025, 0, width, .05, .22);
      box('#49281c', 0, pendantRailY + .02, 0, width, .04, .18);
      for (const z of [-.08, .08]) box('#c49252', 0, pendantRailY, z, width, .003, .005, 'hardware');
    }));
  };
  setHalfWidth(0);

  return {
    cabinet, fridge,
    secretLever: lounge.secretLever,
    arcadeFrames: arcade.frames,
    setArcadeStretch(factor: number) {
      // Extend the moldings, print and click target together, leaving the cabinet in place.
      const stretch = Math.min(1.65, Math.max(.5, factor));
      if (arcade.rail.scale.y === stretch) return;
      arcade.rail.scale.y = stretch;
      invalidate();
    },
    setArcadeBoard(board: string | null) {
      if (arcade.setBoard(board)) invalidate();
    },
    setDaylight: lounge.setDaylight,
    setWinter: lounge.setWinter,
    walls: { library: north.group, entry: south.group, coffee: west.group, banquette: east.group },
    windowPane: lounge.windowPane,
    playWindowCleaner: lounge.windowCleaner.play,
    updateWindowCleaner: lounge.windowCleaner.update,
    coffeeWall: west.group,
    lightSwitch,
    setSwitchOff(off: boolean) {
      setRockerOff(off);
      lounge.setLampOff(off);
    },
    ceiling, setHalfWidth, setBackstageOpen,
    update(camera: Camera, now: number) {
      const travel = progressAt(now);
      if (travel !== lastTravel) {
        lastTravel = travel;
        lounge.setLever(Math.min(1, travel / .22));
        const slide = Math.min(1, Math.max(0, (travel - .13) / .87));
        for (const { sign, panel } of flats) {
          panel.position.x = sign * (openingHalf + .045) * ease(slide);
          panel.position.z = -.31 * ease(Math.min(1, travel / .18));
        }
        if (stage) stage.group.visible = travel > 0;
      }
      for (const { group, normalX, normalZ } of walls) {
        const distance = (camera.position.x - group.position.x) * normalX +
          (camera.position.z - group.position.z) * normalZ;
        group.visible = distance > .12;
        if (group === east.group) {
          cabinet.cutaway(distance, camera.position.z, camera.position.y - floorHeight);
        }
        if (group === west.group) {
          const besideKitchen = Math.abs(camera.position.z) < 2.82 && camera.position.y < floorHeight + 2.10;
          kitchen.visible = !besideKitchen || distance > .92;
        }
      }
      if (north.group.visible) lounge.updateExterior(camera);
      ceiling.visible = camera.position.y < roomCeilingY - .10;
      return travel !== to;
    },
    dispose() {
      cabinet.dispose();
      stage?.dispose();
      libraryFurnishings.removeFromParent();
      lounge.dispose();
      for (const batch of [...furnishingBatches, ...trimBatches]) batch.dispose();
    },
  };
};

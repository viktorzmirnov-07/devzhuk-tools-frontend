import {
  BoxGeometry, CanvasTexture, Color, Group, InstancedBufferAttribute, InstancedMesh, Mesh,
  MeshStandardMaterial, Object3D, PlaneGeometry, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector2,
} from 'three';
import type { BufferGeometry, Camera, Scene } from 'three';
import { buildPokerLounge } from './pokerPreviewLounge';
import { floorHeight } from './pokerFurniture';
import { createJoineryMaterial, createWallPlaster, roomFinish } from './pokerInteriorSurfaces';
import { addPokerKitchen } from './pokerKitchen';
import { makeSoundstage } from './pokerSoundstage';
import { loungeWindow, plasterWithWindow } from './pokerWindowExterior';
import { paintPokerLandscape } from '../props/pokerWallArt';
import parquetColor from '../../assets/textures/pokerParquetColor.webp';
import parquetNormal from '../../assets/textures/pokerParquetNormal.webp';
import parquetRoughness from '../../assets/textures/pokerParquetRoughness.webp';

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

const roomHalfDepth = 3.55;
const minRoomHalfWidth = 4.4;
export const roomCeilingY = floorHeight + 3.05;
export const pendantRailZ = roomHalfDepth / 3;

type PlaceBox = (color: string, x: number, y: number, z: number, width: number, height: number, depth: number,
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

// A three-panel landscape screen print, split from one texture so the horizon continues across the frames.
const hangLandscape = (wall: Group, box: PlaceBox) => {
  const texture = paintedTexture(1024, 256, paintPokerLandscape);
  const print = new MeshStandardMaterial({ map: texture, roughness: 1, emissive: '#302c24', emissiveIntensity: .24 });
  const panels = 3;
  for (let i = 0; i < panels; i++) {
    const x = (i - 1) * .67;
    box('#493c32', x, 1.65, .036, .61, .67, .045);
    box('#ccaf7e', x, 1.65, .062, .585, .645, .014, 'hardware');
    box('#e3d8c4', x, 1.65, .073, .568, .627, .01, 'mount');
    const face = new PlaneGeometry(.49, .54);
    const uv = face.attributes.uv;
    for (let n = 0; n < uv.count; n++) uv.setX(n, (uv.getX(n) + i) / panels);
    const sheet = new Mesh(face, print);
    sheet.name = 'Gallery print ' + (i + 1);
    sheet.position.set(x, 1.65, .080);
    wall.add(sheet);
  }
};

const buildCredenza = (box: PlaceBox) => {
  // A low credenza with recessed plinth, drawer fronts and slim brass pulls.
  box('#352f2a', 0, .055, .21, 1.90, .11, .32);
  box('#75543e', 0, .43, .235, 2.04, .65, .39);
  box('#a68463', 0, .773, .245, 2.09, .038, .43);
  for (const x of [-.75, -.25, .25, .75]) {
    box('#88694e', x, .43, .438, .485, .60, .025);
    box('#c3a370', x, .59, .459, .12, .012, .024, 'hardware');
  }
};

const buildBanquette = (group: Group, box: PlaceBox) => {
  // Set the slats and their end caps in front of the dado rail.
  const flutes = paintedTexture(256, 64, ctx => {
    const oak = ['#9a795b', '#a38364', '#987859', '#a18161'];
    oak.forEach((color, i) => {
      const x = i * 64;
      ctx.fillStyle = '#5f503f'; ctx.fillRect(x, 0, 64, 64);
      ctx.fillStyle = '#866a50'; ctx.fillRect(x + 8, 0, 52, 64);
      ctx.fillStyle = color; ctx.fillRect(x + 10, 0, 46, 64);
      ctx.fillStyle = '#af9271'; ctx.fillRect(x + 10, 0, 2, 64);
      ctx.fillStyle = '#99795c'; ctx.fillRect(x + 31, 0, 1, 64);
    });
  });
  flutes.wrapS = RepeatWrapping;
  flutes.repeat.x = 16;
  flutes.anisotropy = 4;
  // A single mipmapped surface keeps the fine grooves stable at grazing angles.
  const panel = new Mesh(new BoxGeometry(3.08, 1.85, .08), new MeshStandardMaterial({ map: flutes, roughness: .78 }));
  panel.position.set(0, .925, .13);
  panel.receiveShadow = true;
  group.add(panel);
  for (const x of [-1.565, 1.565]) box('#83694f', x, .925, .09, .05, 1.85, .18);
  box('#a78969', 0, 1.865, .10, 3.20, .035, .21);
  box('#473c32', 0, .19, .41, 2.89, .38, .55);
  box('#7d6149', 0, .371, .42, 2.94, .045, .59);
  for (let i = -2; i <= 2; i++) {
    box('#64766b', i * .55, .428, .45, .542, .092, .56, 'linen');
    box('#78867a', i * .55, .706, .225, .542, .468, .11, 'linen');
    box('#858e7d', i * .55, .917, .282, .524, .012, .008, 'linen');
  }
  for (const x of [-1.42, 1.42]) {
    box('#74593f', x, .49, .43, .087, .255, .55);
    box('#a28663', x, .625, .43, .10, .035, .57);
  }
};

const buildEntry = (box: PlaceBox) => {
  const walnut = '#775843', rail = '#9a795a', glass = '#91aaa0';
  box('#3c3630', 0, 1.20, .065, 2.65, 2.40, .12);
  for (const side of [-1, 1]) {
    const door = side * .447, sidelight = side * 1.115;
    box(walnut, door, 1.018, .115, .876, 2.036, .07);
    box('#504437', door, .61, .159, .65, .86, .023);
    box('#81664e', door, .61, .174, .59, .80, .016);
    box(glass, door, 1.53, .16, .65, .68, .028, 'glass');
    // Mitered beads catch the light around the frosted pane and raised lower panel.
    for (const [y, h] of [[1.53, .68], [.61, .86]]) {
      for (const edge of [-1, 1]) {
        box('#946f50', door + edge * .334, y, .179, .018, h + .032, .021);
        box('#946f50', door, y + edge * (h / 2 + .008), .179, .65, .016, .021);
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
  box(rail, 0, 2.055, .148, 1.82, .046, .075);
  box(rail, 0, 2.39, .143, 2.72, .057, .12);
};

export const makePokerEnvironment = (scene: Scene, invalidate: () => void) => {
  const loader = new TextureLoader();
  const floorMap = (url: string) => {
    const texture = loader.load(url, invalidate);
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.anisotropy = 8;
    return texture;
  };
  const parquet = floorMap(parquetColor);
  parquet.colorSpace = SRGBColorSpace;
  const normal = floorMap(parquetNormal), roughness = floorMap(parquetRoughness);
  const floor = new Mesh(new PlaneGeometry(1, 1), new MeshStandardMaterial({
    map: parquet, normalMap: normal, normalScale: new Vector2(.35, .35),
    roughnessMap: roughness, roughness: .94, metalness: 0,
  }));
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
    face.position.y = height / 2;
    group.add(face);
    return { group, face, normalX: Math.sin(turn), normalZ: Math.cos(turn) };
  };
  const north = wall('Library wall', 0), south = wall('Entry wall', Math.PI);
  const west = wall('Coffee wall', Math.PI / 2), east = wall('Banquette wall', -Math.PI / 2);
  const walls = [north, south, east, west];
  north.group.position.z = -roomHalfDepth;
  south.group.position.z = roomHalfDepth;
  const { kitchen, lightSwitch, setSwitchOff: setRockerOff } = addPokerKitchen(west.group, joineryMaterial.map!);
  const gallery = new Group();
  gallery.name = 'Gallery console and prints';
  south.group.add(gallery);
  furnishingBatches.push(joinery(gallery, box => {
    hangLandscape(gallery, box);
    buildCredenza(box);
  }));
  const banquette = new Group();
  banquette.name = 'Slatted banquette';
  east.group.add(banquette);
  furnishingBatches.push(joinery(banquette, box => buildBanquette(banquette, box)));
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
  north.group.add(libraryFurnishings);

  const ceiling = new Group();
  ceiling.name = 'Coffered ceiling';
  scene.add(ceiling);
  const lid = new Mesh(new PlaneGeometry(1, 1), new MeshStandardMaterial({
    map: wallMaterial.map, color: '#ede6d4', roughness: .94, emissive: '#b0a58d', emissiveIntensity: .16,
  }));
  lid.position.y = roomCeilingY;
  lid.rotation.x = Math.PI / 2;
  ceiling.add(lid);

  let halfWidth = 0;
  const setHalfWidth = (tableHalfWidth: number) => {
    // End chairs, a walking aisle and the banquette all share this clearance.
    const next = Math.max(minRoomHalfWidth, tableHalfWidth + 2.45);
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
    for (const map of [parquet, normal, roughness]) map.repeat.set(width / 1.75, depth / 1.75);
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
      } else if (side !== south) side.face.scale.set(length, height, 1);
      if (side !== south) mapPlaster(side.face);
      const trim = (box: PlaceBox) => {
        const course = (color: string, y: number, z: number, h: number, d: number) => {
          const inset = longWall ? 0 : z + d / 2;
          box(color, 0, y, z, length - 2 * inset, h, d);
        };
        course('#59493b', .425, .018, .85, .034);
        const bays = Math.round(length / .48), bay = length / bays;
        for (let i = 0; i < bays; i++) {
          const center = bay * (i + .5) - length / 2;
          box('#65513f', center, .46, .040, bay - .085, .58, .012);
          box('#705a45', center, .46, .051, bay - .105, .55, .014);
        }
        for (let i = 1; i < bays; i++) {
          box('#93765b', length * (i / bays - .5), .45, .047, .031, .77, .025);
        }
        course('#433b32', .055, .051, .110, .060);
        course('#aa896a', .85, .048, .045, .085);
        course('#776654', height - .107, .025, .062, .060);
        course('#b9ab91', height - .064, .042, .04, .088);
        course('#d1c3a8', height - .025, .053, .05, .115);
      };
      if (side === south) {
        for (const { sign, panel } of flats) {
          const seam = sign * openingHalf, edge = sign * halfWidth;
          trimBatches.push(joinery(panel, box => trim(section(box, Math.min(seam, 0), Math.max(seam, 0)))));
          trimBatches.push(joinery(side.group, box => trim(section(box, Math.min(edge, seam), Math.max(edge, seam)))));
        }
      } else trimBatches.push(joinery(side.group, trim));
    }
    trimBatches.push(joinery(ceiling, box => {
      const bays = Math.round(width / 2.25);
      for (let i = 1; i < bays; i++) {
        const x = width * (i / bays - .5);
        box('#ad9b81', x, roomCeilingY - .020, 0, .13, .040, depth);
        box('#a08b70', x, roomCeilingY - .057, 0, .083, .042, depth);
      }
      for (const z of [-pendantRailZ, pendantRailZ]) {
        box('#ad9b81', 0, roomCeilingY - .022, z, width, .040, .13);
        box('#a08b70', 0, roomCeilingY - .059, z, width, .042, .083);
      }
    }));
  };
  setHalfWidth(0);

  return {
    secretLever: lounge.secretLever,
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
          const besideBench = Math.abs(camera.position.z) < 1.65 && camera.position.y < floorHeight + 1.94;
          const clearance = camera.position.y < floorHeight + .97 ? .79 : .21;
          banquette.visible = !besideBench || distance > clearance;
        }
        if (group === west.group) {
          const besideKitchen = Math.abs(camera.position.z) < 2.82 && camera.position.y < floorHeight + 2.10;
          kitchen.visible = !besideKitchen || distance > .92;
        }
      }
      ceiling.visible = camera.position.y < roomCeilingY - .10;
      return travel !== to;
    },
    dispose() {
      stage?.dispose();
      libraryFurnishings.removeFromParent();
      lounge.dispose();
      for (const batch of [...furnishingBatches, ...trimBatches]) batch.dispose();
    },
  };
};

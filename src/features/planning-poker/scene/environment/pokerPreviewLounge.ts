import {
  BoxGeometry, BufferAttribute, CanvasTexture, Color, CylinderGeometry, DoubleSide, Group, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, RepeatWrapping, SphereGeometry,
  SRGBColorSpace, TextureLoader,
} from 'three';
import type { BufferGeometry, Material, Object3D, Texture } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mapFurnitureGrain } from '../materials/pokerMaterials';
import { floorHeight } from './pokerFurniture';
import { clubWallpaper } from './pokerInteriorSurfaces';
import { buildWindowExterior, loungeWindow, plasterWithWindow } from './pokerWindowExterior';
import { makeShelfBooks } from '../props/pokerShelfBooks';
import walnutUrl from '../../assets/textures/pokerPreviewWalnut.webp';

const painted = (width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('The preview requires canvas textures.');
  paint(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
};

// The set stays still. Combine props sharing a material into one draw call.
export const buildPokerLounge = (parent: Object3D, onTextureReady: () => void, layout: 'wallFurnishings' | 'twoSeats') => {
  const geometryBatches = new Map<Material, BufferGeometry[]>();
  const windowParts: BufferGeometry[] = [];
  const textures = new Set<Texture>();
  const meshes: Mesh[] = [];
  const box = new BoxGeometry(1, 1, 1);
  const cylinder = new CylinderGeometry(1, 1, 1, 20);
  const leafShape = new SphereGeometry(1, 8, 6);
  const blade = leafShape.attributes.position;
  for (let i = 0; i < blade.count; i++) {
    const y = blade.getY(i);
    blade.setX(i, blade.getX(i) * (1 - y * .5));
    blade.setZ(i, blade.getZ(i) + y * y * .64);
  }
  leafShape.computeVertexNormals();
  const quad = new PlaneGeometry(1, 1);
  const shade = new CylinderGeometry(.48, 1, 1, 24, 1, true);
  const shapes: BufferGeometry[] = [box, cylinder, leafShape, quad, shade];
  const transform = new Group();
  const matte = new MeshStandardMaterial({ roughness: .82, vertexColors: true });

  const prop = (
    shape: BufferGeometry, finish: Material | Color, x: number, y: number, z: number,
    sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0,
  ) => {
    transform.position.set(x, y, z);
    transform.rotation.set(rx, ry, rz);
    const geometry = shape.clone().scale(sx, sy, sz);
    const material = finish instanceof Color ? matte : finish;
    if (finish instanceof Color) {
      const colors = new Float32Array(geometry.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) finish.toArray(colors, i);
      geometry.setAttribute('color', new BufferAttribute(colors, 3));
    }
    if (shape === box && (material === walnut || material === oak)) {
      mapFurnitureGrain(geometry, sx >= sy && sx >= sz ? 'x' : sy >= sz ? 'y' : 'z');
    }
    transform.updateMatrix();
    geometry.applyMatrix4(transform.matrix);
    const batch = geometryBatches.get(material);
    if (batch) batch.push(geometry);
    else geometryBatches.set(material, [geometry]);
    return geometry;
  };
  // The frame, sill and planter keep their shadows when the camera cuts
  // away the plaster wall. The glass itself lets light pass through.
  const windowProp: typeof prop = (...args) => {
    const shape = prop(...args);
    if (layout === 'wallFurnishings') windowParts.push(shape.clone().deleteAttribute('color'));
    return shape;
  };

  const flat = (color: string) => new MeshBasicMaterial({ color });
  // CC0 photo material by Dimitrios Savva and Rico Cilliers: polyhaven.com/a/wood_table_001.
  const wood = new TextureLoader().load(walnutUrl, onTextureReady);
  wood.colorSpace = SRGBColorSpace;
  wood.wrapS = wood.wrapT = RepeatWrapping;
  wood.anisotropy = 8;
  textures.add(wood);
  const walnut = new MeshStandardMaterial({ map: wood, color: '#f4d0b1', roughness: .36 });
  const oak = new MeshStandardMaterial({ map: wood, color: '#fff2d6', roughness: .42 });
  const brass = new MeshStandardMaterial({ color: '#e2ab62', metalness: .57, roughness: .30 });
  const dark = new Color('#342820');
  const clay = new Color('#a96446');
  const glazedRim = new Color('#ce9261');

  if (layout === 'twoSeats') {
    const paper = clubWallpaper(14, 5);
    textures.add(paper);
    const wall = plasterWithWindow(14, 5, 2);
    shapes.push(wall);
    prop(wall, new MeshStandardMaterial({ map: paper, roughness: .88 }), 0, 2, loungeWindow.z, 1, 1, 1);
    prop(box, oak, 0, floorHeight - .045, -.5, 14, .09, 13);
    prop(box, walnut, 0, .61, -3.17, 14, 1.22, .12);
    prop(box, oak, 0, 1.25, -3.12, 14, .07, .16);
    prop(box, brass, 0, 1.25, -3.04, 14, .014, .006);
    for (let x = -5.8; x <= 6; x += .33) prop(box, oak, x, .58, -3.09, .052, 1.14, .04);
  }
  const { x: wx, y: wy, width: ww, height: wh } = loungeWindow;
  const exterior = buildWindowExterior(parent);
  for (const side of [-1, 1]) {
    windowProp(box, walnut, wx + side * ww / 2, wy, -3.19, .13, wh + .16, .48);
    windowProp(box, walnut, wx, wy + side * wh / 2, -3.19, ww, .12, .48);
    windowProp(box, oak, wx + side * ww / 2, wy, -3.04, .095, wh + .10, .15);
    windowProp(box, oak, wx, wy + side * wh / 2, -3.04, ww, .085, .15);
  }
  const glass = new MeshStandardMaterial({
    color: '#c5e2e3', metalness: .2, roughness: .2, transparent: true, opacity: .035, depthWrite: false,
  });
  prop(quad, glass, wx, wy, -3.17, ww - .11, wh - .1, 1);
  for (const offset of [-.24, .23]) windowProp(box, dark, wx + ww * offset, wy, -3.03, .043, wh, .09);
  windowProp(box, dark, wx, wy + .38, -3.03, ww, .042, .09);
  windowProp(box, oak, wx, wy - wh * .5 - .06, -2.99, ww + .23, .075, .34);
  windowProp(box, brass, wx + ww * .23, wy - .22, -2.971, .05, .16, .035);
  windowProp(box, brass, wx + ww * .23 + .05, wy - .17, -2.945, .13, .023, .035);

  // Books, a glazed planter and an angled reading lamp ground the left side.
  const shelfX = -2.42;
  for (const y of [1.35, 2.21, 3.12]) {
    prop(box, oak, shelfX, y, -2.88, 2.55, .085, .46);
    prop(box, brass, shelfX, y, -2.649, 2.53, .012, .006);
  }
  for (const x of [-3.60, -1.24]) prop(box, dark, x, 2.18, -2.94, .04, 2.13, .045);
  const shelfBooks = makeShelfBooks();
  parent.add(shelfBooks.books);
  // Brass ledges hold the face-out hardbacks on the eye-level shelf.
  for (const x of [-2.54, -1.80]) prop(box, brass, x, 1.403, -2.686, .486, .023, .039);
  const leaf = new Color('#50715a'), leafLight = new Color('#879e64');
  const plant = (x: number, base: number, z: number, size: number, place = prop) => {
    place(cylinder, clay, x, base + size * .1, z, size * .16, size * .2, size * .16);
    place(cylinder, glazedRim, x, base + size * .205, z, size * .172, size * .035, size * .172);
    for (let i = 0; i < 13; i++) {
      const angle = i * 2.4;
      const reach = (.13 + i % 3 * .04) * size;
      const h = (.26 + i % 4 * .055) * size;
      place(leafShape, i % 3 ? leaf : leafLight, x + Math.sin(angle) * reach, base + h, z + Math.cos(angle) * reach,
        .059 * size, .19 * size, .03 * size, Math.cos(angle) * .65, angle, -Math.sin(angle) * .65);
    }
  };
  plant(-2.74, 2.253, -2.80, .84);
  plant(2.69, 1.38, -2.89, .72, windowProp);
  const lampX = -3.34;
  prop(cylinder, brass, lampX, 1.416, -2.80, .16, .045, .16);
  prop(cylinder, brass, lampX, 1.62, -2.80, .022, .4, .022);
  const shadeCloth = painted(128, 32, ctx => {
    ctx.fillStyle = '#e3c194'; ctx.fillRect(0, 0, 128, 32);
    for (let x = 0; x < 128; x += 4) {
      ctx.fillStyle = '#ab865b'; ctx.fillRect(x, 0, 1, 32);
      ctx.fillStyle = '#f5d9b1'; ctx.fillRect(x + 1, 0, 1, 32);
    }
    ctx.fillStyle = '#835026'; ctx.fillRect(0, 0, 128, 2); ctx.fillRect(0, 30, 128, 2);
  });
  textures.add(shadeCloth);
  const lampShade = new MeshStandardMaterial({ map: shadeCloth, emissive: '#ffac50', emissiveIntensity: .85, roughness: .9, side: DoubleSide });
  const lampGlow = new PointLight(0xffa252, .48, 1.65, 2);
  lampGlow.position.set(lampX, 1.83, -2.80);
  parent.add(lampGlow);
  prop(shade, lampShade, lampX, 1.92, -2.80, .25, .32, .25);
  const lampDiffuser = flat('#ffe2ad');
  prop(cylinder, lampDiffuser, lampX, 1.762, -2.80, .237, .01, .237);

  for (const [material, batch] of geometryBatches) {
    const geometry = mergeGeometries(batch);
    for (const item of batch) item.dispose();
    if (!geometry) throw new Error('Unable to assemble lounge props.');
    const mesh = new Mesh(geometry, material);
    mesh.receiveShadow = material instanceof MeshStandardMaterial && !material.transparent;
    mesh.castShadow = layout === 'twoSeats' && mesh.receiveShadow;
    parent.add(mesh);
    meshes.push(mesh);
  }
  for (const shape of shapes) shape.dispose();
  const windowFrame = windowParts.length ? mergeGeometries(windowParts) : undefined;
  for (const part of windowParts) part.dispose();

  let lampOff = false, sunlight = .15;
  const syncLamp = () => {
    const warmth = lampOff ? 0 : 1 - sunlight * .86;
    lampGlow.intensity = .48 * warmth;
    lampShade.emissiveIntensity = .85 * warmth;
    lampDiffuser.color.setHex(lampOff ? 0x746f65 : 0xffe2ad);
  };
  return {
    windowFrame, lampGlow,
    windowPane: exterior.pane,
    setWinter: exterior.setWinter,
    updateExterior: exterior.updateExterior,
    setDaylight(daylight: number, dusk: number, azimuth = 0) {
      exterior.setDaylight(daylight, dusk, azimuth);
      sunlight = daylight;
      syncLamp();
    },
    windowCleaner: exterior.cleaner,
    secretLever: shelfBooks.lever,
    setLampOff(off: boolean) {
      lampOff = off;
      syncLamp();
    },
    setLever: shelfBooks.setLever,
    dispose() {
      windowFrame?.dispose();
      shelfBooks.dispose();
      lampGlow.removeFromParent();
      exterior.dispose();
      for (const mesh of meshes) { mesh.removeFromParent(); mesh.geometry.dispose(); }
      for (const material of geometryBatches.keys()) material.dispose();
      for (const texture of textures) texture.dispose();
    },
  };
};

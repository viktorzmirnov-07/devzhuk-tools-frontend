import {
  BoxGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SphereGeometry,
  SRGBColorSpace, TextureLoader,
} from 'three';
import type { BufferGeometry, Material, Object3D, Texture } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mapFurnitureGrain, pokerSurface } from '../materials/pokerMaterials';
import { floorHeight } from './pokerFurniture';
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
  const textures = new Set<Texture>();
  const meshes: Mesh[] = [];
  const box = new BoxGeometry(1, 1, 1);
  const cylinder = new CylinderGeometry(1, 1, 1, 64);
  const sphere = new SphereGeometry(1, 16, 12);
  const quad = new PlaneGeometry(1, 1);
  const shade = new CylinderGeometry(.48, 1, 1, 40, 1, true);
  const shapes: BufferGeometry[] = [box, cylinder, sphere, quad, shade];
  const transform = new Group();

  const prop = (
    shape: BufferGeometry, material: Material, x: number, y: number, z: number,
    sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0,
  ) => {
    transform.position.set(x, y, z);
    transform.rotation.set(rx, ry, rz);
    const geometry = shape.clone().scale(sx, sy, sz);
    if (shape === box && (material === walnut || material === oak)) {
      mapFurnitureGrain(geometry, sx >= sy && sx >= sz ? 'x' : sy >= sz ? 'y' : 'z');
    }
    transform.updateMatrix();
    geometry.applyMatrix4(transform.matrix);
    const batch = geometryBatches.get(material);
    if (batch) batch.push(geometry);
    else geometryBatches.set(material, [geometry]);
  };

  const matte = (color: string, roughness = .82) => new MeshStandardMaterial({ color, roughness });
  const flat = (color: string) => new MeshBasicMaterial({ color });
  const printed = (texture: Texture, unlit = false) => {
    textures.add(texture);
    return unlit ? new MeshBasicMaterial({ map: texture, toneMapped: false }) : new MeshStandardMaterial({ map: texture, roughness: .9 });
  };
  // CC0 photo material by Dimitrios Savva and Rico Cilliers: polyhaven.com/a/wood_table_001.
  const wood = new TextureLoader().load(walnutUrl, onTextureReady);
  wood.colorSpace = SRGBColorSpace;
  wood.wrapS = wood.wrapT = RepeatWrapping;
  wood.anisotropy = 8;
  textures.add(wood);
  const walnut = new MeshStandardMaterial({ map: wood, color: '#cfaa89', roughness: .44 });
  const oak = new MeshStandardMaterial({ map: wood, color: '#fff0cd', roughness: .54 });
  const brass = new MeshStandardMaterial({ color: '#bea47f', metalness: .55, roughness: .36 });
  const dark = matte('#313934');
  const clay = matte('#a96446');
  const cork = pokerSurface('fabric', 0xb3835a, 2);
  if (cork.map) textures.add(cork.map);

  if (layout === 'twoSeats') {
    const plaster = painted(768, 256, ctx => {
      const daylight = ctx.createLinearGradient(0, 0, 768, 180);
      daylight.addColorStop(0, '#847567'); daylight.addColorStop(.47, '#a1917c'); daylight.addColorStop(1, '#8c928d');
      ctx.fillStyle = daylight; ctx.fillRect(0, 0, 768, 256);
      const lamplight = ctx.createRadialGradient(265, 129, 2, 265, 129, 75);
      lamplight.addColorStop(0, '#f7ca8590'); lamplight.addColorStop(.45, '#e9b67949'); lamplight.addColorStop(1, '#c39d6600');
      ctx.fillStyle = lamplight; ctx.fillRect(0, 0, 768, 256);
    });
    const wall = plasterWithWindow(14, 5, 2);
    shapes.push(wall);
    prop(wall, printed(plaster), 0, 2, loungeWindow.z, 1, 1, 1);
    prop(box, oak, 0, floorHeight - .045, -.5, 14, .09, 13);
    prop(box, matte('#4c3d36'), 0, .61, -3.17, 14, 1.22, .12);
    prop(box, oak, 0, 1.25, -3.12, 14, .07, .16);
    for (let x = -5.8; x <= 6; x += .33) prop(box, oak, x, .58, -3.09, .052, 1.14, .04);
  }
  const { x: wx, y: wy, width: ww, height: wh } = loungeWindow;
  const exterior = buildWindowExterior(parent);
  for (const side of [-1, 1]) {
    prop(box, walnut, wx + side * ww / 2, wy, -3.19, .13, wh + .16, .48);
    prop(box, walnut, wx, wy + side * wh / 2, -3.19, ww, .12, .48);
    prop(box, oak, wx + side * ww / 2, wy, -3.04, .095, wh + .10, .15);
    prop(box, oak, wx, wy + side * wh / 2, -3.04, ww, .085, .15);
  }
  const glass = new MeshStandardMaterial({
    color: '#c5e2e3', metalness: .2, roughness: .2, transparent: true, opacity: .035, depthWrite: false,
  });
  prop(quad, glass, wx, wy, -3.17, ww - .11, wh - .1, 1);
  for (const offset of [-.24, .23]) prop(box, dark, wx + ww * offset, wy, -3.03, .043, wh, .09);
  prop(box, dark, wx, wy + .38, -3.03, ww, .042, .09);
  prop(box, oak, wx, wy - wh * .5 - .06, -2.99, ww + .23, .075, .34);
  prop(box, brass, wx + ww * .23, wy - .22, -2.971, .05, .16, .035);
  prop(box, brass, wx + ww * .23 + .05, wy - .17, -2.945, .13, .023, .035);

  // Books, a glazed planter and an angled reading lamp ground the left side.
  const shelfX = -2.42;
  for (const y of [1.35, 2.21, 3.12]) prop(box, oak, shelfX, y, -2.88, 2.55, .085, .46);
  for (const x of [-3.60, -1.24]) prop(box, dark, x, 2.18, -2.94, .04, 2.13, .045);
  const shelfBooks = makeShelfBooks();
  parent.add(shelfBooks.books);
  // Brass ledges hold the face-out hardbacks on the eye-level shelf.
  for (const x of [-2.54, -1.80]) prop(box, brass, x, 1.403, -2.686, .486, .023, .039);
  const leaf = matte('#50715a'), leafLight = matte('#718359');
  const plant = (x: number, base: number, z: number, size: number) => {
    prop(cylinder, clay, x, base + size * .1, z, size * .16, size * .2, size * .16);
    prop(cylinder, cork, x, base + size * .205, z, size * .172, size * .035, size * .172);
    for (let i = 0; i < 13; i++) {
      const angle = i * 2.4;
      const reach = (.13 + i % 3 * .04) * size;
      const h = (.26 + i % 4 * .055) * size;
      prop(sphere, i % 3 ? leaf : leafLight, x + Math.sin(angle) * reach, base + h, z + Math.cos(angle) * reach,
        .059 * size, .19 * size, .03 * size, Math.cos(angle) * .65, angle, -Math.sin(angle) * .65);
    }
  };
  plant(-2.74, 2.253, -2.80, .84);
  plant(2.69, 1.38, -2.89, .72);
  const lampX = -3.34;
  prop(cylinder, brass, lampX, 1.416, -2.80, .16, .045, .16);
  prop(cylinder, brass, lampX, 1.62, -2.80, .022, .4, .022);
  const shadeCloth = painted(128, 32, ctx => {
    ctx.fillStyle = '#e3c194'; ctx.fillRect(0, 0, 128, 32);
    for (let x = 0; x < 128; x += 4) {
      ctx.fillStyle = '#ab865b'; ctx.fillRect(x, 0, 1, 32);
      ctx.fillStyle = '#f5d9b1'; ctx.fillRect(x + 1, 0, 1, 32);
    }
    ctx.fillStyle = '#b99770'; ctx.fillRect(0, 0, 128, 2); ctx.fillRect(0, 30, 128, 2);
  });
  textures.add(shadeCloth);
  const lampShade = new MeshStandardMaterial({ map: shadeCloth, emissive: '#b87f40', emissiveIntensity: .33, roughness: .9, side: DoubleSide });
  prop(shade, lampShade, lampX, 1.92, -2.80, .25, .32, .25);
  const lampDiffuser = flat('#ffe2ad');
  prop(cylinder, lampDiffuser, lampX, 1.762, -2.80, .237, .01, .237);

  for (const [material, batch] of geometryBatches) {
    const geometry = mergeGeometries(batch);
    for (const item of batch) item.dispose();
    if (!geometry) throw new Error('Unable to assemble lounge props.');
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = material instanceof MeshStandardMaterial && !material.transparent;
    parent.add(mesh);
    meshes.push(mesh);
  }
  for (const shape of shapes) shape.dispose();

  return {
    windowPane: exterior.pane,
    windowCleaner: exterior.cleaner,
    secretLever: shelfBooks.lever,
    setLampOff(off: boolean) {
      lampShade.emissiveIntensity = off ? 0 : .33;
      lampDiffuser.color.set(off ? '#746f65' : '#ffe2ad');
    },
    setLever: shelfBooks.setLever,
    dispose() {
      shelfBooks.dispose();
      exterior.dispose();
      for (const mesh of meshes) { mesh.removeFromParent(); mesh.geometry.dispose(); }
      for (const material of geometryBatches.keys()) material.dispose();
      for (const texture of textures) texture.dispose();
    },
  };
};

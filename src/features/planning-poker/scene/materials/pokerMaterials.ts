import type { BufferGeometry, Material, Object3D, Texture, Vector3 } from 'three';
import { BufferAttribute, CanvasTexture, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import clothUrl from '../../assets/textures/pokerCloth.webp';
import leatherUrl from '../../assets/textures/pokerLeatherGrain.webp';

// The walnut scan runs vertically in image space. Assign metres before rotating a
// part so the apron, chair legs, seat frame and short tray dividers all cut along its grain.
export const mapFurnitureGrain = (geometry: BufferGeometry, longAxis: 'x' | 'y' | 'z', cut = 0) => {
  const { position, normal, uv } = geometry.attributes;
  const grain = { x: 0, y: 1, z: 2 }[longAxis];
  // Rounded edges and turned legs have smooth vertex normals. Always project
  // all three corners of a loose triangle onto the same plane. Indexed boxes
  // already split their vertices at each face.
  const stride = geometry.index ? 1 : 3;
  const u = .37 + .18 * Math.sin(cut * 17), v = .21 + .31 * Math.sin(cut * 7);
  for (let i = 0; i < position.count; i += stride) {
    let nx = 0, ny = 0, nz = 0;
    for (let j = i; j < i + stride; j++) {
      nx += normal.getX(j);
      ny += normal.getY(j);
      nz += normal.getZ(j);
    }
    const face = Math.abs(ny) >= Math.max(Math.abs(nx), Math.abs(nz)) ? 1 : Math.abs(nx) > Math.abs(nz) ? 0 : 2;
    const along = grain === face ? (grain + 1) % 3 : grain;
    const across = 3 - along - face;
    for (let j = i; j < i + stride; j++)
      uv.setXY(j, u + position.getComponent(j, across) / .48, v + position.getComponent(j, along) / 1.08);
  }
};

// RoundedBoxGeometry unwraps each of its six faces into a full texture tile.
// Convert those UVs to metres so the rolled welt has the same grain as the seat.
export const makeCushion = (width: number, height: number, depth: number, radius: number, scale: Vector3) => {
  const shape = new RoundedBoxGeometry(width, height, depth, 1, radius);
  const [w, h, d] = [width, height, depth].map((span, i) => (span + (Math.PI / 2 - 2) * radius) * scale.getComponent(i));
  const { uv, normal } = shape.attributes;
  const tone = new BufferAttribute(new Float32Array(uv.count * 3), 3);
  shape.groups.forEach(({ start, count }, side) => {
    const across = side < 2 ? d : w, along = side === 2 || side === 3 ? d : h;
    for (let i = start; i < start + count; i++) {
      uv.setXY(i, uv.getX(i) * across, uv.getY(i) * along);
      // A restrained warm polish on the parts that see the most wear.
      const curve = 1 - Math.max(Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i)));
      const wear = curve * .6;
      tone.setXYZ(i, 1 + wear, 1 + wear * .83, 1 + wear * .55);
    }
  });
  shape.setAttribute('color', tone);
  return shape;
};

export const pokerSurface = (kind: 'felt' | 'leather' | 'fabric', color: number, repeat = 1, onLoad?: () => void) => {
  if (kind === 'felt' || kind === 'leather') {
    const leather = kind === 'leather';
    const map = new TextureLoader().load(leather ? leatherUrl : clothUrl, onLoad);
    map.colorSpace = SRGBColorSpace;
    map.wrapS = map.wrapT = RepeatWrapping;
    map.repeat.set(repeat, repeat);
    map.anisotropy = 8;
    return new MeshStandardMaterial({
      color, map, bumpMap: map, bumpScale: leather ? .0012 : .00055,
      roughness: leather ? .46 : .94, vertexColors: leather,
    });
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to draw room materials');
  context.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
  context.fillRect(0, 0, 256, 256);
  let seed = 173;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let dot = 0; dot < 16000; dot++) {
    context.fillStyle = random() > .5 ? '#ffffff0c' : '#00000010';
    context.fillRect(random() * 256, random() * 256, 1, 3);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.anisotropy = 4;
  return new MeshStandardMaterial({
    map, roughness: .96,
    metalness: 0,
  });
};

export const releaseMeshes = (scene: Object3D) => {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  scene.traverse(object => {
    if (!(object instanceof Mesh)) return;
    geometries.add(object.geometry);
    for (const surface of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(surface);
      for (const texture of [surface.map, surface.normalMap, surface.roughnessMap, surface.bumpMap])
        if (texture) textures.add(texture);
    }
  });
  for (const texture of textures) texture.dispose();
  for (const surface of materials) surface.dispose();
  for (const geometry of geometries) geometry.dispose();
};

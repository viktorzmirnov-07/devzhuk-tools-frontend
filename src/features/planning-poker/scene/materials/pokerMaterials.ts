import type { BufferGeometry, Material, Object3D, Texture } from 'three';
import { CanvasTexture, Mesh, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader } from 'three';
import clothUrl from '../../assets/textures/pokerCloth.webp';
import leatherUrl from '../../assets/textures/pokerLeatherGrain.webp';

// The walnut scan runs vertically in image space. Assign metres before rotating a
// part so the apron, chair legs, seat frame and short tray dividers all cut along its grain.
export const mapFurnitureGrain = (geometry: BufferGeometry, longAxis: 'x' | 'y' | 'z') => {
  const { position, normal, uv } = geometry.attributes;
  const grain = { x: 0, y: 1, z: 2 }[longAxis];
  for (let i = 0; i < position.count; i++) {
    const face = Math.abs(normal.getY(i)) > .65 ? 1 : Math.abs(normal.getX(i)) > .65 ? 0 : 2;
    const along = grain === face ? (grain + 1) % 3 : grain;
    const across = 3 - along - face;
    uv.setXY(i, .37 + position.getComponent(i, across) / .48, .21 + position.getComponent(i, along) / 1.08);
  }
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
      color, map, bumpMap: map, bumpScale: leather ? .006 : .0015,
      roughness: leather ? .54 : .93,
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

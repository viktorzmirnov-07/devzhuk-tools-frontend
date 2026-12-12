import {
  BufferAttribute, CanvasTexture, ImageLoader, RepeatWrapping, SRGBColorSpace, Vector3,
  type MeshStandardMaterial, type SkinnedMesh,
} from 'three';
import type { PreviewAppearance } from '../../model/pokerPreviewAppearance';
import fabricUrl from '../../assets/textures/pokerWardrobeWeaves.webp';

type Cut = PreviewAppearance['garment'];
const patterns = [
  ['tee', .88], ['blouse', .56], ['cardigan', .97], ['blazer', .80],
  ['hoodie', .94], ['polo', .86], ['overshirt', .90], ['bomber', .52],
] as const satisfies ReadonlyArray<readonly [Cut, number]>;
const swatches = new Map<Cut, { map: CanvasTexture; roughness: number }>();

// Each cut gets an independent mip chain from one bundled textile atlas.
// All people in the room and wardrobe preview share these eight small maps.
export const loadWardrobeFabric = async () => {
  const atlas: HTMLImageElement = await new ImageLoader().loadAsync(fabricUrl);
  const size = atlas.width / 4;
  for (const [index, [cut, roughness]] of patterns.entries()) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = size;
    tile.getContext('2d')!.drawImage(atlas, (index % 4) * size, Math.floor(index / 4) * size, size, size, 0, 0, size, size);
    const map = new CanvasTexture(tile);
    map.name = cut + ' weave';
    map.colorSpace = SRGBColorSpace;
    map.wrapS = map.wrapT = RepeatWrapping;
    map.anisotropy = 4;
    swatches.set(cut, { map, roughness });
  }
};

export const releaseWardrobeFabric = () => {
  for (const { map } of swatches.values()) map.dispose();
  swatches.clear();
};

export const applyWardrobeFabric = (material: MeshStandardMaterial | undefined, cut: Cut) => {
  const swatch = swatches.get(cut === 'henley' ? 'polo' : cut === 'turtleneck' ? 'cardigan' : cut);
  if (!material || !swatch) return;
  if (!material.map) material.needsUpdate = true;
  material.map = swatch.map;
  material.roughness = swatch.roughness;
};

// The bundled rigs have no UVs. Measure the fabric in the upright bind pose
// so it follows each vertex through the seated posture, idle motion and sip.
export const mapWardrobeFabric = (mesh: SkinnedMesh) => {
  const geometry = mesh.geometry;
  if (geometry.hasAttribute('uv')) return;
  const positions = geometry.getAttribute('position');
  const values = new Float32Array(positions.count * 2);
  const point = new Vector3();
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
    values[2 * i] = (point.x + point.z * .38) / .19;
    values[2 * i + 1] = (point.y + point.z * .12) / .19;
  }
  geometry.setAttribute('uv', new BufferAttribute(values, 2));
};

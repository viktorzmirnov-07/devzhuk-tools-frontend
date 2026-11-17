import { CanvasTexture, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from 'three';

/** Small deterministic textures keep the lounge self-contained and inexpensive to render. */
export function pokerSurface(kind: 'wood' | 'felt' | 'leather' | 'fabric', color: number, repeat = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to draw room materials');
  context.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
  context.fillRect(0, 0, 256, 256);
  let seed = 173;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  if (kind === 'wood') {
    for (let line = 0; line < 180; line++) {
      const y = random() * 256;
      context.strokeStyle = random() > .5 ? '#f4cf9d18' : '#26140a22';
      context.lineWidth = .4 + random() * 1.6;
      context.beginPath(); context.moveTo(0, y);
      context.bezierCurveTo(75, y + random() * 12 - 6, 185, y + random() * 12 - 6, 256, y);
      context.stroke();
    }
  } else {
    for (let dot = 0; dot < 16000; dot++) {
      context.fillStyle = random() > .5 ? '#ffffff0c' : '#00000010';
      context.fillRect(random() * 256, random() * 256, 1, kind === 'fabric' ? 3 : 1);
    }
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.anisotropy = 4;
  return new MeshStandardMaterial({
    map, roughness: kind === 'wood' ? .48 : kind === 'leather' ? .56 : .96,
    metalness: 0,
  });
}

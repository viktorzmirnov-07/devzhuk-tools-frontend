import { CanvasTexture, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { floorHeight } from '../environment/pokerFurniture';

// One end panel and a repeating pair of centre panels keep the woven
// border at the same scale for a short table and a full 32-seat room.
const pitch = .36;
const weave = () => {
  const cloth = document.createElement('canvas');
  cloth.width = 384; cloth.height = 864;
  const ctx = cloth.getContext('2d')!;
  ctx.fillStyle = '#692032';
  ctx.fillRect(0, 0, 384, 864);
  const diamond = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + w, y);
    ctx.lineTo(x, y + h); ctx.lineTo(x - w, y); ctx.closePath(); ctx.fill();
  };
  for (let row = 1; row < 8; row++) for (let col = 1; col < 3; col++) {
    const x = col * 96 + 48, y = row * 96 + 48;
    diamond(x, y, 47, 47, '#782438');
    diamond(x, y, 39, 39, '#6c2130');
    diamond(x, y, 7, 12, '#983747');
    diamond(x, y, 12, 7, '#983747');
  }
  const line = (offset: number, thickness: number, colour: string) => {
    ctx.strokeStyle = colour; ctx.lineWidth = thickness;
    ctx.strokeRect(offset, offset, cloth.width - 2 * offset, cloth.height - 2 * offset);
  };
  line(48, 96, '#381621');
  line(48, 70, '#163c34');
  line(48, 55, '#902134');
  for (const inset of [9,18,78,87]) line(inset, 4, '#d19e59');
  for (let col = 0; col < 4; col++) for (let row = 0; row < 9; row++) {
    if (row > 0 && row < 8 && col > 0 && col < 3) continue;
    ctx.save();
    ctx.translate(48 + col * 96, 48 + row * 96);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      diamond(0, -16, 5, 10, i % 2 ? '#d79d60' : '#f7dfa5');
    }
    diamond(0, 0, 6, 6, '#ffda8b');
    if (col < 3 && (row === 0 || row === 8)) diamond(48, 0, 10, 17, '#d89c55');
    if (row < 8 && (col === 0 || col === 3)) diamond(0, 48, 17, 10, '#d89c55');
    ctx.restore();
  }
  ctx.fillStyle = '#25092129';
  for (let y = 0; y < cloth.height; y += 3) ctx.fillRect(0, y, cloth.width, 1);
  ctx.fillStyle = '#ffdab51a';
  for (let x = 0; x < cloth.width; x += 3) ctx.fillRect(x, 0, 1, cloth.height);
  const map = new CanvasTexture(cloth);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
};

const panels = (halfWidth: number) => {
  const count = Math.round(2 * (halfWidth + 1.04) / pitch);
  const strips = Array.from({ length: count }, (_, i) => {
    const part = new PlaneGeometry(pitch, pitch * 9);
    const col = i === 0 ? 0 : i === count - 1 ? 3 : 2 - i % 2;
    const uv = part.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setX(j, (col + uv.getX(j)) / 4);
    return part.translate((i + .5 - count / 2) * pitch, 0, 0);
  });
  const geometry = mergeGeometries(strips)!.rotateX(-Math.PI / 2);
  for (const strip of strips) strip.dispose();
  return geometry;
};

export const makeChristmasRug = (halfWidth: number) => {
  const rug = new Mesh(panels(halfWidth), new MeshStandardMaterial({ map: weave(), roughness: .97 }));
  rug.position.y = floorHeight + .001;
  rug.receiveShadow = true;
  rug.name = 'Woven star rug';
  return {
    rug,
    fit(nextWidth: number) {
      if (nextWidth === halfWidth) return;
      halfWidth = nextWidth;
      rug.geometry.dispose();
      rug.geometry = panels(halfWidth);
    },
  };
};

import { BoxGeometry, CanvasTexture, Group, Mesh, MeshStandardMaterial, SRGBColorSpace } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Rect = readonly [number, number, number, number];
const front: Rect = [0, 0, 448, 640], back: Rect = [512, 0, 448, 640];
const spine: Rect = [448, 0, 64, 640], cloth: Rect = [0, 650, 256, 100];
const paper: Rect = [0, 776, 960, 240];
const bookHeight = .63, bookWidth = .46, bookDepth = .098;

const binding = (secret: boolean) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to paint the library books.');
  const title = secret ? 'secret lever' : 'Claude for dummies';
  const cover = secret ? '#263e3e' : '#f4cc48', ink = secret ? '#ffedbb' : '#172326';
  ctx.fillStyle = cover; ctx.fillRect(0, 0, 1024, 1024);
  ctx.fillStyle = secret ? '#fbdec614' : '#68452916';
  for (let y = 0; y < 755; y += 4) ctx.fillRect(0, y, 1024, 1);
  ctx.textAlign = 'center';
  if (secret) {
    ctx.strokeStyle = '#bd9860'; ctx.lineWidth = 5;
    ctx.strokeRect(15, 16, 418, 608); ctx.strokeRect(527, 16, 418, 608);
    ctx.lineWidth = 2; ctx.strokeRect(24, 25, 400, 590);
    ctx.fillStyle = ink; ctx.font = 'bold 111px Georgia, serif';
    ctx.fillText('secret', 224, 183, 359);
    ctx.fillText('lever', 224, 289, 351);
    // A brass linkage stamped into the cloth binding.
    ctx.lineCap = 'round'; ctx.lineWidth = 17; ctx.strokeStyle = '#c69854';
    ctx.beginPath(); ctx.moveTo(142, 487); ctx.lineTo(163, 461); ctx.lineTo(283, 378); ctx.stroke();
    ctx.fillStyle = '#e5c588'; ctx.beginPath(); ctx.arc(286, 375, 21, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(159, 465, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = cover; ctx.beginPath(); ctx.arc(159, 465, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#bd9860'; ctx.fillRect(98, 533, 252, 4); ctx.fillRect(190, 547, 68, 3);
  } else {
    ctx.fillStyle = '#172326'; ctx.fillRect(0, 266, 448, 374);
    ctx.font = '900 118px Arial, sans-serif'; ctx.fillText('Claude', 222, 204, 401);
    ctx.fillStyle = '#f4cc48'; ctx.font = 'italic bold 80px Georgia, serif';
    ctx.fillText('for', 223, 353);
    ctx.fillStyle = '#fff4ce'; ctx.font = '900 98px Arial, sans-serif';
    ctx.fillText('dummies', 223, 451, 407);
    ctx.strokeStyle = '#e4bd50'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(178, 538); ctx.lineTo(222, 520); ctx.lineTo(266, 539);
    ctx.lineTo(266, 565); ctx.lineTo(222, 548); ctx.lineTo(178, 565); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(222, 521); ctx.lineTo(222, 547); ctx.stroke();
  }
  ctx.fillStyle = secret ? '#162b2d' : '#272e2c'; ctx.fillRect(448, 0, 64, 640);
  ctx.fillStyle = '#dbbf82'; for (const y of [18, 32, 603, 618]) ctx.fillRect(448, y, 64, 5);
  ctx.save(); ctx.translate(480, 320); ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#fff1ca'; ctx.font = 'bold 37px Georgia, serif'; ctx.fillText(title, 0, 12, 540); ctx.restore();
  ctx.fillStyle = '#e9dfc5'; ctx.fillRect(0, 768, 1024, 256);
  ctx.fillStyle = '#aa97734d';
  for (let y = 769; y < 1023; y += 3) ctx.fillRect(0, y, 1024, y % 5 ? 1 : 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};

const hardcover = (secret: boolean) => {
  const coverBoard = .009, width = bookWidth, height = bookHeight, depth = bookDepth;
  const block = (w: number, h: number, d: number, x: number, z: number, faces: Rect[]) => {
    const shape = new BoxGeometry(w, h, d);
    const uv = shape.getAttribute('uv');
    faces.forEach(([u, v, dw, dh], face) => {
      for (let j = 0; j < 4; j++) {
        const i = face * 4 + j;
        // A texel of inset avoids bleeding from the neighbouring panel after minification.
        const acrossPages = faces[face] === paper && face < 2;
        const s = acrossPages ? uv.getY(i) : uv.getX(i), t = acrossPages ? uv.getX(i) : uv.getY(i);
        uv.setXY(i, (u + 1 + s * (dw - 2)) / 1024, 1 - (v + 1 + (1 - t) * (dh - 2)) / 1024);
      }
    });
    return shape.translate(x, 0, z);
  };
  const pieces = [
    block(width, height, coverBoard, 0, depth / 2, [cloth, cloth, cloth, cloth, front, cloth]),
    block(width, height, coverBoard, 0, -depth / 2, [cloth, cloth, cloth, cloth, cloth, back]),
    block(.014, height, depth, -width / 2 + .007, 0, [cloth, spine, cloth, cloth, cloth, cloth]),
    block(width - .024, height - .024, depth - coverBoard, .003, 0, Array<Rect>(6).fill(paper)),
  ];
  const geometry = mergeGeometries(pieces)!;
  for (const piece of pieces) piece.dispose();
  const texture = binding(secret);
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ map: texture, roughness: .81 }));
  mesh.name = secret ? 'secret lever' : 'Claude for dummies';
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};

const makeSpineRow = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to paint the book bindings.');
  const colors = ['#914341', '#325653', '#b99d65', '#627363', '#995e43', '#3c4d69'];
  colors.forEach((color, i) => {
    const x = i * 64;
    ctx.fillStyle = color; ctx.fillRect(x, 0, 64, 256);
    ctx.fillStyle = '#f3dfbc18';
    for (let y = 1; y < 256; y += 4) ctx.fillRect(x + 1, y, 62, 1);
    const curve = ctx.createLinearGradient(x, 0, x + 64, 0);
    curve.addColorStop(0, '#211b2166'); curve.addColorStop(.24, '#ffffff0a');
    curve.addColorStop(.68, '#ffffff00'); curve.addColorStop(1, '#17181c66');
    ctx.fillStyle = curve; ctx.fillRect(x, 0, 64, 256);
    ctx.fillStyle = '#e1c693';
    for (const y of [17, 21, 193 + i * 3, 236]) ctx.fillRect(x + 3, y, 58, 2);
    ctx.strokeStyle = '#dcc69a'; ctx.lineWidth = 1;
    ctx.strokeRect(x + 9, 41 + i * 3, 46, 57);
    for (let j = 0; j < 3; j++) ctx.fillRect(x + 17 + j * 3, 60 + i * 3 + j * 6, 30 - j * 6, 2);
  });
  ctx.fillStyle = '#e4d9bf'; ctx.fillRect(384, 0, 128, 256);
  ctx.fillStyle = '#9c927a66';
  for (let x = 386; x < 510; x += 3) ctx.fillRect(x, 0, 1, 256);
  const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 8;
  const copies = [];
  for (let row = 0; row < 2; row++) for (let i = 0; i < (row ? 3 : 5); i++) {
    const h = .28 + ((i * 11 + row * 5) % 8) * .027, color = (row * 3 + i) % colors.length;
    const volume = new BoxGeometry(.122, h, .23);
    const uv = volume.getAttribute('uv');
    for (let j = 0; j < uv.count; j++) {
      const face = Math.floor(j / 4), u = uv.getX(j), v = uv.getY(j);
      if (face === 4) uv.setXY(j, (color * 64 + 1 + u * 62) / 512, .008 + v * .984);
      else if (face === 0 || face === 1) uv.setXY(j, (color * 64 + 5 + u * 54) / 512, .30 + v * .24);
      else uv.setXY(j, (386 + (face === 5 ? v : u) * 122) / 512, .007 + (face === 5 ? u : v) * .986);
    }
    volume.translate((row ? -3.49 : -2.30) + i * .14, 2.253 + h / 2, -2.80);
    copies.push(volume);
  }
  const mesh = new Mesh(mergeGeometries(copies)!, new MeshStandardMaterial({ map, roughness: .9 }));
  for (const volume of copies) volume.dispose();
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};

export const makeShelfBooks = () => {
  const books = new Group();
  const shelved = makeSpineRow();
  books.add(shelved);
  const claude = hardcover(false), lever = hardcover(true);
  const display = (book: typeof claude, x: number, angle: number) => {
    const stand = new Group();
    stand.position.set(x, 1.404, -2.695);
    stand.rotation.y = angle;
    stand.rotation.x = -.10;
    // Hinge at the lower front edge so the pages lift cleanly off the shelf.
    book.position.set(0, bookHeight / 2, -bookDepth / 2 - .0045);
    stand.add(book); books.add(stand);
    return stand;
  };
  display(claude, -2.54, .12);
  const hinge = display(lever, -1.80, .10);
  return {
    books, lever,
    setLever(progress: number) {
      hinge.rotation.x = -.10 + .61 * Math.min(1, Math.max(0, progress));
    },
    dispose() {
      books.removeFromParent();
      for (const book of [claude, lever, shelved]) {
        book.geometry.dispose(); book.material.map?.dispose(); book.material.dispose();
      }
    },
  };
};

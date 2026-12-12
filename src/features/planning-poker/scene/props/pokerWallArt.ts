import { CanvasTexture, SRGBColorSpace } from 'three';

type Ink = CanvasRenderingContext2D;
const gold = '#ffcb68', cream = '#fff2c8', mint = '#82e9b9', coral = '#ff805b';
const width = 320, height = 400;

const disc = (ctx: Ink, x: number, y: number, radius: number, color: string) => {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
};

const diamond = (ctx: Ink, x: number, y: number, size: number, color: string) => {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(x, y - size); ctx.lineTo(x + size * .72, y);
  ctx.lineTo(x, y + size); ctx.lineTo(x - size * .72, y); ctx.fill();
};

const blocks = (ctx: Ink) => {
  const jewel = (x: number, y: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x - 18, y - 18, 36, 36);
    ctx.fillStyle = '#fff8d180'; ctx.fillRect(x - 18, y - 18, 36, 4);
    ctx.fillStyle = '#4015365c'; ctx.fillRect(x - 18, y + 13, 36, 5);
    diamond(ctx, x, y, 10, '#44252055');
  };
  // A falling cross, with room in the stepped pile for its bottom point.
  ctx.fillStyle = '#ffdf83aa';
  for (const x of [112, 160, 208]) ctx.fillRect(x, 35, 3, x === 160 ? 13 : 43);
  for (const offset of [-39, 0, 39]) {
    jewel(160 + offset, 110, gold);
    if (offset) jewel(160, 110 + offset, gold);
  }
  for (const side of [-1, 1]) {
    for (const [x, y] of [[2, 0], [1, 0], [2, 1]]) jewel(160 + side * x * 39, 235 - y * 39, side < 0 ? mint : coral);
    for (const y of [157, 196, 235]) jewel(160 + side * 117, y, side < 0 ? '#8fb5ef' : '#bd9aec');
  }
};

const snake = (ctx: Ink) => {
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(53, 211); ctx.lineTo(237, 211); ctx.lineTo(237, 142);
  ctx.lineTo(82, 142); ctx.lineTo(82, 73); ctx.lineTo(165, 73);
  ctx.strokeStyle = '#1c3e33'; ctx.lineWidth = 52; ctx.stroke();
  ctx.strokeStyle = mint; ctx.lineWidth = 40; ctx.stroke();
  for (const [x, y] of [[92, 211], [137, 211], [182, 211], [237, 211], [237, 142], [187, 142], [137, 142], [82, 142], [82, 73]])
    diamond(ctx, x, y, 13, '#238268');
  ctx.fillStyle = mint; ctx.beginPath(); ctx.roundRect(124, 45, 70, 56, 23); ctx.fill();
  disc(ctx, 168, 63, 10, cream); disc(ctx, 171, 63, 6, '#142333');
  ctx.strokeStyle = coral; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(191, 80); ctx.lineTo(207, 80); ctx.lineTo(215, 72);
  ctx.moveTo(207, 80); ctx.lineTo(215, 88); ctx.stroke();
  // The snake's next snack is a poker chip.
  disc(ctx, 252, 76, 30, cream); disc(ctx, 252, 76, 27, coral);
  ctx.save(); ctx.translate(252, 76); ctx.fillStyle = cream;
  for (let i = 0; i < 6; i++) { ctx.fillRect(-6, -28, 12, 8); ctx.rotate(Math.PI / 3); }
  ctx.restore();
  diamond(ctx, 252, 76, 14, cream);
};

const ticTacToe = (ctx: Ink, board: string) => {
  ctx.lineCap = 'round';
  ctx.lineWidth = 6; ctx.strokeStyle = '#ffe4aa';
  ctx.beginPath();
  for (const d of [-37, 37]) {
    ctx.moveTo(160 + d, 38); ctx.lineTo(160 + d, 250);
    ctx.moveTo(54, 144 + d); ctx.lineTo(266, 144 + d);
  }
  ctx.stroke();
  ctx.lineWidth = 14;
  for (let index = 0; index < 9; index++) {
    const x = 86 + index % 3 * 74, y = 70 + Math.floor(index / 3) * 74;
    if (board[index] === 'X') {
      ctx.strokeStyle = coral; ctx.beginPath();
      ctx.moveTo(x - 18, y - 18); ctx.lineTo(x + 18, y + 18);
      ctx.moveTo(x - 18, y + 18); ctx.lineTo(x + 18, y - 18); ctx.stroke();
    } else if (board[index] === 'O') {
      ctx.strokeStyle = mint; ctx.beginPath(); ctx.arc(x, y, 21, 0, Math.PI * 2); ctx.stroke();
    }
  }
};

const poster = (ctx: Ink, index: number, title: string, tint: string, illustration: () => void, live = false) => {
  ctx.save(); ctx.translate(index * width, 0);
  const enamel = ctx.createRadialGradient(160, 140, 16, 160, 140, 211);
  enamel.addColorStop(0, tint); enamel.addColorStop(1, '#0b1c20');
  ctx.fillStyle = enamel; ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#dcb574'; ctx.lineWidth = 3; ctx.strokeRect(10, 10, 300, 380);
  for (const x of [23, 297]) for (const y of [25, 375]) diamond(ctx, x, y, 10, gold);
  ctx.save();
  illustration();
  ctx.restore();
  ctx.fillStyle = '#cf9d57';
  ctx.fillRect(33, 270, 254, 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = cream;
  ctx.font = '900 43px Georgia, serif';
  ctx.fillText(title, 160, 321, 266);
  ctx.fillStyle = gold;
  ctx.font = 'bold 25px system-ui, sans-serif';
  ctx.fillText(live ? 'OPEN GAME' : index === 2 ? 'PLAY  •  2P' : 'PLAY', 160, 364);
  for (const x of [53, 267]) diamond(ctx, x, 355, 8, gold);
  ctx.restore();
};

// Draw a single atlas and repaint only the right-hand print when the match changes.
export const createArcadeArt = () => {
  const canvas = document.createElement('canvas');
  canvas.width = width * 3; canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  poster(ctx, 0, 'BRASS BLOCKS', '#29565a', () => blocks(ctx));
  poster(ctx, 1, 'SNAKE', '#763438', () => snake(ctx));
  const paintMatch = (board: string | null) => poster(ctx, 2, 'TIC-TAC-TOE', '#2c4562',
    () => ticTacToe(ctx, board ?? 'X.O.X.O.X'), board !== null);
  paintMatch(null);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  let last: string | null = null;
  return {
    texture,
    setBoard(board: string | null) {
      if (last === board) return false;
      last = board;
      paintMatch(board);
      texture.needsUpdate = true;
      return true;
    },
  };
};

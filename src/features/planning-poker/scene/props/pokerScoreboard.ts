import {
  BoxGeometry, CanvasTexture, Color, CylinderGeometry, Float32BufferAttribute, Group, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Vector3,
  type BufferGeometry, type Camera,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dealerZ, floorHeight } from '../environment/pokerFurniture';
import { getDealerResults, type DealerResults } from '../../model/pokerRoundResults';
import type { RoomState } from '../../api/pokerApi';

export const scoreboardZ = dealerZ - .40;
export const scoreboardTop = floorHeight + 2.61;
export const scoreboardWidth = 1.36;
const height = .53, lowerWidth = 1.24;
const pageSize = 3, pageDuration = 4400;

export const makePokerScoreboard = (ceilingY: number) => {
  const board = new Group();
  board.name = 'Overhead scoreboard';
  board.position.set(0, scoreboardTop - height / 2, scoreboardZ);
  const halfSize = scoreboardWidth / 2, lowerHalf = lowerWidth / 2;
  const halfHeight = height / 2;
  const metal = new MeshStandardMaterial({ vertexColors: true, metalness: .45, roughness: .44 });
  const caseParts: BufferGeometry[] = [];
  const stock = (geometry: BufferGeometry, tint: string, x: number, y: number, z: number) => {
    const piece = geometry.index ? geometry.toNonIndexed() : geometry;
    if (piece !== geometry) geometry.dispose();
    piece.translate(x, y, z);
    const color = new Color(tint);
    const rgb = new Float32Array(piece.getAttribute('position').count * 3);
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i);
    piece.setAttribute('color', new Float32BufferAttribute(rgb, 3));
    caseParts.push(piece);
  };
  stock(new CylinderGeometry(halfSize * Math.SQRT2, lowerHalf * Math.SQRT2, height, 4, 1, false, Math.PI / 4),
    '#253433', 0, 0, 0);
  for (const [edge, y] of [[scoreboardWidth, halfHeight], [lowerWidth, -halfHeight]]) {
    stock(new BoxGeometry(edge + .025, .026, edge + .025), '#53605d', 0, y, 0);
    stock(new BoxGeometry(edge + .027, .009, edge + .027), '#c9a574', 0, y + .011, 0);
  }
  stock(new BoxGeometry(scoreboardWidth - .012, .008, scoreboardWidth - .012), '#303c3a', 0, halfHeight + .017, 0);
  for (const sign of [-1, 1]) {
    for (let slot = 0; slot < 5; slot++)
      stock(new BoxGeometry(.76, .004, .012), '#1b2525', 0, halfHeight + .022, sign * (.40 + .039 * slot));
  }
  // Four slim steel drops leave the display on the roof unobstructed in overhead views.
  const anchorY = ceilingY - board.position.y;
  const rodLength = anchorY - halfHeight;
  const casePartCount = caseParts.length;
  for (const x of [-.52, .52]) for (const z of [-.52, .52]) {
    stock(new CylinderGeometry(.047, .047, .025, 12), '#535c59', x, anchorY - .0125, z);
    stock(new CylinderGeometry(.012, .012, rodLength, 10), '#8e9892', x, halfHeight + rodLength / 2, z);
    stock(new CylinderGeometry(.029, .032, .04, 10), '#465553', x, halfHeight + .03, z);
  }
  for (const z of [-.52, .52])
    stock(new BoxGeometry(1.16, .024, .074), '#414c4a', 0, anchorY - .019, z);
  const suspension = new Mesh(mergeGeometries(caseParts.slice(casePartCount))!, metal);
  const casing = new Mesh(mergeGeometries(caseParts.slice(0, casePartCount))!, metal);
  for (const piece of caseParts) piece.dispose();
  board.add(casing, suspension);

  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 426;
  const ctx = canvas.getContext('2d')!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const display = new MeshBasicMaterial({ map: texture, toneMapped: false });
  const sideParts: BufferGeometry[] = [];
  const lean = Math.atan2(halfSize - lowerHalf, height);
  for (let i = 0; i < 4; i++) {
    const side = new PlaneGeometry(lowerWidth - .026, height / Math.cos(lean) - .030);
    side.rotateX(lean).translate(0, 0, (halfSize + lowerHalf) / 2 + .003).rotateY(i * Math.PI / 2);
    sideParts.push(side);
  }
  const sides = new Mesh(mergeGeometries(sideParts)!, display);
  for (const side of sideParts) side.dispose();
  sides.name = 'Four scoreboard screens';
  const overheadFace = new PlaneGeometry(lowerWidth - .06, .61);
  const roof = new Mesh(overheadFace, display), underside = new Mesh(overheadFace, display);
  roof.name = 'Scoreboard roof display';
  underside.name = 'Scoreboard underside display';
  roof.position.y = halfHeight + .024;
  underside.position.y = -halfHeight - .016;
  roof.rotation.set(-Math.PI / 2, 0, 0, 'YXZ');
  underside.rotation.set(Math.PI / 2, 0, 0, 'YXZ');
  board.add(sides, roof, underside);

  const warm = '#ffdc8c', white = '#f5faf3', mint = '#aad9c7';
  let last = '', page = 0, since = 0, round = 0, voted = 0, players = 0;
  let result: DealerResults | null = null;
  const cameraUp = new Vector3();
  const text = (value: string, x: number, y: number, size: number, color: string,
    align: CanvasTextAlign, maxWidth: number, weight = 700) => {
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + size + 'px system-ui, sans-serif';
    ctx.fillText(value, x, y, maxWidth);
  };
  const paint = () => {
    ctx.fillStyle = '#112322';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#274440';
    ctx.fillRect(0, 0, canvas.width, 80);
    text('ROUND ' + String(round).padStart(2, '0'), 24, 42, 48, white, 'left', 375);
    const pages = result ? Math.ceil(result.groups.length / pageSize) : 0;
    text(pages > 1 ? 'VOTES  ' + (page + 1) + '/' + pages : result ? 'RESULTS' : 'VOTING',
      998, 42, 48, mint, 'right', 480);
    if (!result) {
      text(voted + ' / ' + players, 512, 241, 229, warm, 'center', 930, 750);
      text('VOTED', 512, 376, 60, white, 'center', 900);
    } else if (!result.groups.length) {
      text('No votes', 512, 248, 140, white, 'center', 940);
    } else {
      ctx.fillStyle = '#41605a';
      ctx.fillRect(465, 99, 3, 306);
      text('ESTIMATE', 232, 129, 53, mint, 'center', 423);
      text(result.estimateCard ?? '—', 232, 276, 217, warm, 'center', 417, 750);
      const visible = result.groups.slice(page * pageSize, (page + 1) * pageSize);
      const rowHeight = Math.min(137, 312 / visible.length);
      const fontSize = Math.min(109, rowHeight * .83);
      visible.forEach(({ card, count }, index) => {
        const y = 251 + (index - (visible.length - 1) / 2) * rowHeight;
        text(card, 502, y, fontSize, white, 'left', 286);
        text('×' + count, 995, y, fontSize * .85, mint, 'right', 184);
      });
    }
    texture.needsUpdate = true;
  };
  return {
    board,
    update(room: RoomState, next = getDealerResults(room)) {
      const votes = room.players.filter(p => p.hasVoted).length;
      const key = JSON.stringify([room.round, votes, room.players.length, next?.estimateCard,
        next?.groups.map(g => [g.card, g.count])]);
      if (key === last) return;
      last = key;
      round = room.round; voted = votes; players = room.players.length; result = next;
      since = performance.now(); page = 0;
      paint();
    },
    faceCamera(camera: Camera, now: number, ceilingVisible: boolean) {
      // The vertical displays stay fixed. Only the two horizontal inserts orient their lettering.
      cameraUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
      // Cut away the mount with the ceiling when orbiting high enough to read the roof.
      suspension.visible = ceilingVisible || cameraUp.y > .79;
      const quarter = Math.PI / 2;
      roof.rotation.y = Math.round(Math.atan2(-cameraUp.x, -cameraUp.z) / quarter) * quarter;
      underside.rotation.y = roof.rotation.y + Math.PI;
      const pages = Math.ceil((result?.groups.length ?? 0) / pageSize);
      if (pages <= 1) return Infinity;
      const elapsed = Math.max(0, now - since);
      const nextPage = Math.floor(elapsed / pageDuration) % pages;
      if (nextPage !== page) { page = nextPage; paint(); }
      return pageDuration - elapsed % pageDuration;
    },
    dispose() {
      board.removeFromParent();
      casing.geometry.dispose(); suspension.geometry.dispose(); sides.geometry.dispose(); overheadFace.dispose();
      metal.dispose(); display.dispose(); texture.dispose();
    },
  };
};

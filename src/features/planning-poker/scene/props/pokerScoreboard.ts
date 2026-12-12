import { CanvasTexture, Mesh, MeshBasicMaterial, SRGBColorSpace } from 'three';
import { getDealerResults, type DealerResults } from '../../model/pokerRoundResults';
import type { RoomState } from '../../api/pokerApi';
import { createScoreboardCase } from './pokerScoreboardCase';

export { scoreboardTop, scoreboardWidth, scoreboardZ } from './pokerScoreboardCase';

const pageSize = 3, pageDuration = 4400;
const gold = '#ffdb91', cream = '#fff4da', mint = '#a6e3c9';

export const makePokerScoreboard = (ceilingY: number) => {
  const housing = createScoreboardCase(ceilingY);
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 340;
  const ctx = canvas.getContext('2d')!;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const display = new MeshBasicMaterial({ map: texture, toneMapped: false });
  const sides = new Mesh(housing.screens, display);
  sides.name = 'Four scoreboard screens';
  housing.board.add(sides);

  let last = '', page = 0, since = 0, round = 0, voted = 0, players = 0;
  let result: DealerResults | null = null;
  const text = (value: string, x: number, y: number, size: number, color: string, maxWidth: number) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = 'bold ' + size + 'px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(value, x, y, maxWidth);
  };
  const enamel = ctx.createLinearGradient(0, 0, 0, canvas.height);
  enamel.addColorStop(0, '#193f37');
  enamel.addColorStop(.58, '#0f2c27');
  enamel.addColorStop(1, '#081c19');

  const paint = () => {
    ctx.fillStyle = enamel;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#b99155'; ctx.lineWidth = 5;
    ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);
    ctx.fillStyle = '#0a211f';
    ctx.fillRect(8, 8, 306, 324);
    ctx.fillStyle = '#b99155';
    ctx.fillRect(313, 35, 3, 270);
    ctx.save(); ctx.translate(314, 170); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = gold; ctx.fillRect(-10, -10, 20, 20); ctx.restore();

    if (!result) {
      text('ROUND', 160, 74, 51, gold, 246);
      text(String(round).padStart(2, '0'), 160, 205, 156, cream, 250);
      text('VOTED', 665, 59, 52, mint, 554);
      text(voted + ' / ' + players, 665, 178, 176, gold, 605);
      // A brass segment fills for each player, without identifying votes.
      const stride = 598 / Math.max(1, players);
      for (let i = 0; i < players; i++) {
        ctx.fillStyle = i < voted ? gold : '#36564c';
        ctx.fillRect(366 + i * stride + 3, 286, stride - 6, 15);
      }
    } else {
      text('ESTIMATE', 160, 74, 47, mint, 250);
      text(result.estimateCard ?? '—', 160, 205, 156, gold, 250);
      if (!result.groups.length) {
        text('No votes', 665, 170, 105, cream, 570);
      } else {
        const pages = Math.ceil(result.groups.length / pageSize);
        const visible = result.groups.slice(page * pageSize, (page + 1) * pageSize);
        const step = Math.min(290, 618 / visible.length);
        visible.forEach(({ card, count }, index) => {
          const x = 665 + (index - (visible.length - 1) / 2) * step;
          text(card, x, 114, 125, cream, step - 12);
          text('×' + count, x, 237, 78, mint, step - 12);
        });
        if (pages > 1) for (let i = 0; i < pages; i++) {
          ctx.fillStyle = page === i ? gold : '#41635b';
          ctx.fillRect(640 + (i - (pages - 1) / 2) * 62, 298, 50, 9);
        }
      }
    }
    texture.needsUpdate = true;
  };

  return {
    board: housing.board, screens: [sides], setLamp: housing.setLamp,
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
    tick(now: number, ceilingVisible: boolean) {
      housing.suspension.visible = ceilingVisible;
      const pages = Math.ceil((result?.groups.length ?? 0) / pageSize);
      if (pages <= 1) return Infinity;
      const elapsed = Math.max(0, now - since);
      const nextPage = Math.floor(elapsed / pageDuration) % pages;
      if (nextPage !== page) { page = nextPage; paint(); }
      return pageDuration - elapsed % pageDuration;
    },
    dispose() {
      housing.dispose();
      display.dispose();
      texture.dispose();
    },
  };
};

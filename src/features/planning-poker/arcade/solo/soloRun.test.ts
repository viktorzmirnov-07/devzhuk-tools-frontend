import { expect, it } from 'vitest';
import { playMove, startRun, type Move, type SoloGame } from './soloRun';

const controls: Record<string, Move> = { l: 'left', r: 'right', u: 'up', d: 'down', t: 'tick', x: 'drop' };
const replay = (game: SoloGame, seed: number, moves: string) =>
  [...moves].reduce((run, input) => playMove(run, controls[input]), startRun(game, seed));

// These seeds and inputs also exercise the C# replay verifier.
it('counts ignored Snake turns in the random sequence', () => {
  const moves = 'lttttttuttltt';
  const run = replay('snake', 1, moves);
  expect(run).toMatchObject({ moves, board: { score: 20, chip: 4 } });
  expect(playMove(run, 'drop')).toBe(run);
});

it('reproduces a Brass Blocks line clear and the seventh-piece stud', () => {
  const moves = 'llltxrurrrrxldxrrxlllxurxrx';
  const run = replay('blocks', 42, moves);
  expect(run).toMatchObject({ moves, board: { score: 122, placed: 7, next: { id: 3 } } });
});

it('stops capturing inputs once a game ends', () => {
  const snake = replay('snake', 42, 'ttttttttttt');
  const blocks = replay('blocks', 1, 'xxxxxxxxxx');
  expect(snake.board).toMatchObject({ score: 10, over: true });
  expect(blocks.board).toMatchObject({ score: 25, over: true });
  expect(playMove(snake, 'up')).toBe(snake);
  expect(playMove(blocks, 'drop')).toBe(blocks);
});

it('keeps the game playable after the last rankable move', () => {
  const last = replay('blocks', 1, 'l'.repeat(32767) + 'x');
  expect(last.moves).toHaveLength(32768);
  const beyond = playMove(last, 'drop');
  expect(beyond.moves).toBeNull();
  expect(beyond.board.score).toBeGreaterThan(last.board.score);
});

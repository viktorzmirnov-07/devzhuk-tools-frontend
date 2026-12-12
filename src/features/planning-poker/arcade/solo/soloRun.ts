import { newBlocks, playBlocks, type Blocks, type Direction } from './brassBlocks';
import { advance, newSnake, steer, type Snake } from './snake';

export type SoloGame = 'blocks' | 'snake';
export type Move = Direction | 'drop' | 'tick';
type Run = { seed: number; rng: number; board: Blocks | Snake; moves: string | null };
const code: Record<Move, string> = { left: 'l', right: 'r', up: 'u', down: 'd', tick: 't', drop: 'x' };
const maxMoves = 32768;

// Keep the replay protocol in sync with the API. Consume one xorshift32 draw
// at setup and one per action, even for blocked moves and ignored turns.
const nextRandom = (x: number) => {
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return x >>> 0;
};

export const startRun = (game: SoloGame, seed: number): Run => {
  const rng = nextRandom(seed);
  const board = game === 'blocks' ? newBlocks(rng / 4294967296) : newSnake();
  return { seed, rng, board, moves: '' };
};

export const playMove = (run: Run, action: Move): Run => {
  const { board, moves } = run;
  if (board.over) return run;
  const rng = nextRandom(run.rng);
  const random = rng / 4294967296;
  let next: Run['board'];
  if (board.kind === 'blocks') {
    next = playBlocks(board, action === 'tick' ? 'down' : action, random);
  } else {
    if (action === 'drop') return run;
    next = action === 'tick' ? advance(board, random) : steer(board, action);
  }
  return {
    seed: run.seed, rng, board: next,
    moves: moves !== null && moves.length < maxMoves ? moves + code[action] : null,
  };
};

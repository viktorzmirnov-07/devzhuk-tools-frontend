import type { Direction } from './brassBlocks';

export const side = 16;
const offsets = { left: -1, right: 1, up: -side, down: side };
export type Snake = {
  kind: 'snake';
  body: number[];
  chip: number | null;
  heading: Direction;
  turns: Direction[];
  score: number;
  over: boolean;
};
export const newSnake = (): Snake => ({
  kind: 'snake', body: [53, 52, 51, 50], chip: 59, heading: 'right', turns: [], score: 0, over: false,
});

// Buffer quick corner turns between ticks without allowing instant reversals.
export const steer = (state: Snake, turn: Direction): Snake => {
  const from = offsets[state.turns.at(-1) ?? state.heading];
  if (state.over || state.turns.length >= 2 || Math.abs(from) === Math.abs(offsets[turn])) return state;
  return { ...state, turns: [...state.turns, turn] };
};

export const advance = (state: Snake, random: number): Snake => {
  if (state.over) return state;
  const heading = state.turns[0] ?? state.heading;
  const head = state.body[0];
  const cell = head + offsets[heading];
  const eats = cell === state.chip;
  const tail = eats ? state.body : state.body.slice(0, -1);
  if (cell < 0 || cell >= side ** 2 || Math.abs(cell % side - head % side) > 1 || tail.includes(cell)) {
    return { ...state, over: true };
  }
  const body = [cell, ...tail];
  const next = { ...state, body, heading, turns: state.turns.slice(1) };
  if (!eats) return next;
  const taken = new Set(body);
  const empty = Array.from({ length: side ** 2 }, (_, index) => index).filter(i => !taken.has(i));
  const chip = empty[Math.floor(random * empty.length)] ?? null;
  return { ...next, chip, score: state.score + 10, over: chip === null };
};

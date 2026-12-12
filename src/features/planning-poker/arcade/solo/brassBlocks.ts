export const columns = 9, rows = 13;
type Shape = [number, number][];

// Six jewel cuts and a single brass stud every seventh turn to fill narrow gaps.
const shapes: Shape[] = [
  [[0, 0], [1, 0]],
  [[0, 0], [0, 1], [1, 1]],
  [[0, 0], [1, 0], [2, 0]],
  [[0, 0], [1, 0], [1, 1], [2, 1]],
  [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1]],
  [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]],
  [[0, 0]],
];
const stud = shapes.length - 1;
const width = (shape: Shape) => Math.max(...shape.map(([x]) => x)) + 1;
const height = (shape: Shape) => Math.max(...shape.map(([, y]) => y)) + 1;
export const piece = (id: number) => ({
  id, shape: shapes[id], x: Math.floor((columns - width(shapes[id])) / 2), y: 0,
});
type Piece = ReturnType<typeof piece>;
export type Blocks = {
  kind: 'blocks';
  cells: (number | null)[];
  active: Piece;
  next: Piece;
  placed: number;
  score: number;
  over: boolean;
};
export const newBlocks = (random: number): Blocks => ({
  kind: 'blocks', cells: Array(columns * rows).fill(null), active: piece(1),
  next: piece(Math.floor(random * stud)), placed: 0, score: 0, over: false,
});
const fits = (cells: Blocks['cells'], { shape, x, y }: Piece) =>
  shape.every(([dx, dy]) => x + dx >= 0 && x + dx < columns && cells[(y + dy) * columns + x + dx] === null);

export const landing = ({ cells, active }: Blocks) => {
  let fallen = active;
  while (fits(cells, { ...fallen, y: fallen.y + 1 })) fallen = { ...fallen, y: fallen.y + 1 };
  return fallen;
};

const settle = (state: Blocks, dropped: Piece, random: number): Blocks => {
  const cells = state.cells.slice();
  for (const [x, y] of dropped.shape) cells[(y + dropped.y) * columns + x + dropped.x] = dropped.id;
  const remaining = [];
  for (let i = 0; i < cells.length; i += columns) {
    const row = cells.slice(i, i + columns);
    if (row.includes(null)) remaining.push(...row);
  }
  const removed = cells.length - remaining.length;
  const board = Array(removed).fill(null).concat(remaining);
  const placed = state.placed + 1;
  return {
    kind: 'blocks', cells: board, active: state.next, placed,
    next: piece((placed + 2) % 7 === 0 ? stud : Math.floor(random * stud)),
    score: state.score + dropped.shape.length + 100 * (removed / columns) ** 2,
    over: !fits(board, state.next),
  };
};

export type Direction = 'left' | 'right' | 'down' | 'up';
export const playBlocks = (state: Blocks, move: Direction | 'drop', random: number): Blocks => {
  if (state.over) return state;
  if (move === 'drop') return settle(state, landing(state), random);
  const { active, cells } = state;
  if (move === 'up') {
    const h = height(active.shape);
    const shape: Shape = active.shape.map(([x, y]) => [h - y - 1, x]);
    // Let a rotation slide inward when the piece is flush against an edge.
    const rotated = {
      ...active, shape, x: Math.min(active.x, columns - width(shape)), y: Math.min(active.y, rows - height(shape)),
    };
    return fits(cells, rotated) ? { ...state, active: rotated } : state;
  }
  const dx = move === 'left' ? -1 : move === 'right' ? 1 : 0;
  const candidate = { ...active, x: active.x + dx, y: active.y + (move === 'down' ? 1 : 0) };
  if (fits(cells, candidate)) return { ...state, active: candidate };
  return move === 'down' ? settle(state, active, random) : state;
};

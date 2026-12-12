import { describe, expect, it } from 'vitest';
import { columns, landing, newBlocks, piece, playBlocks, rows } from './brassBlocks';
import { advance, newSnake, side, steer } from './snake';

describe('Brass Blocks', () => {
  it('slides a rotating bar inside the right wall and blocks moves through settled jewels', () => {
    let game = playBlocks({ ...newBlocks(0), active: piece(2) }, 'up', 0);
    for (let i = 0; i < columns; i++) game = playBlocks(game, 'right', 0);
    expect(game.active.x).toBe(columns - 1);
    const horizontal = playBlocks(game, 'up', 0);
    expect(horizontal.active.x).toBe(columns - 3);
    expect(horizontal.active.shape).toHaveLength(3);
    game.cells[columns - 2] = 4;
    expect(playBlocks(game, 'up', 0)).toBe(game);
    expect(playBlocks(game, 'left', 0)).toBe(game);
  });

  it('uses the same landing point for a hard drop and gravity, clearing two rows together', () => {
    let game = playBlocks({ ...newBlocks(.6), active: piece(0) }, 'up', .1);
    game.cells.fill(3, -2 * columns);
    game.cells[(rows - 1) * columns + game.active.x] = null;
    game.cells[(rows - 2) * columns + game.active.x] = null;
    game.cells[(rows - 3) * columns] = 2;
    const drop = playBlocks(game, 'drop', .5);
    expect(landing(game).y).toBe(rows - 2);
    expect(drop.score).toBe(402);
    expect(drop.cells.filter(c => c !== null)).toEqual([2]);
    expect(drop.cells[(rows - 1) * columns]).toBe(2);
    expect(drop.active).toEqual(game.next);
    for (let i = 0; i < rows - 1; i++) game = playBlocks(game, 'down', .5);
    expect(game).toEqual(drop);
  });

  it('previews a single brass stud for turn seven and ends on obstructed entry', () => {
    const game = playBlocks({ ...newBlocks(.1), placed: 4 }, 'drop', .5);
    expect(game.next.shape).toEqual([[0, 0]]);
    let stuck = game;
    for (let i = 0; i < rows; i++) stuck = playBlocks(stuck, 'drop', 0);
    expect(stuck.over).toBe(true);
    expect(playBlocks(stuck, 'left', .2)).toBe(stuck);
  });
});

describe('Snake', () => {
  it('buffers two quick turns and rejects reversals, including queued reversals', () => {
    const game = newSnake();
    expect(steer(game, 'left')).toBe(game);
    const down = steer(game, 'down');
    expect(steer(down, 'up')).toBe(down);
    const queued = steer(down, 'left');
    expect(steer(queued, 'up')).toBe(queued);
    const result = advance(advance(queued, .2), .2);
    expect(result.body[0]).toBe(game.body[0] + side - 1);
    expect(result.turns).toEqual([]);
  });

  it('grows after collecting a chip and only places the next chip on an empty cell', () => {
    const game = advance({ ...newSnake(), chip: 54 }, 52 / 251);
    expect(game.score).toBe(10);
    expect(game.body.length).toBe(5);
    expect(game.body).not.toContain(game.chip);
    expect(game.chip).toBe(57);
  });

  it('distinguishes a vacated tail from a collision and never wraps through walls', () => {
    const game = newSnake();
    expect(advance({ ...game, body: [0, side, side + 1, 1] }, 0).over).toBe(false);
    expect(advance({ ...game, body: [0, side, side + 1, 1, 2] }, 0).over).toBe(true);
    expect(advance({ ...game, body: [side - 1] }, 0).over).toBe(true);
    expect(advance({ ...game, body: [0], heading: 'up' }, 0).over).toBe(true);
  });

  it('ends a full-board win without attempting to spawn another chip', () => {
    const body = Array.from({ length: side * side - 1 }, (_, i) => i + 1);
    const win = advance({ ...newSnake(), body, chip: 0, heading: 'left' }, .8);
    expect(win).toMatchObject({ over: true, chip: null });
  });
});

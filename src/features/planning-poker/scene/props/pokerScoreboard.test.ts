import { Mesh, Raycaster, Scene, Vector3 } from 'three';
import { afterEach, expect, it, onTestFinished, vi } from 'vitest';
import type { RoomState } from '../../api/pokerApi';
import { makePokerScoreboard } from './pokerScoreboard';

afterEach(() => vi.restoreAllMocks());

const setup = () => {
  const noop = () => {};
  const fillText = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    createLinearGradient: () => ({ addColorStop: noop }), fillText,
    fillRect: noop, strokeRect: noop, restore: noop, rotate: noop, save: noop, translate: noop,
  } as unknown as CanvasRenderingContext2D);
  const scoreboard = makePokerScoreboard(3.2);
  const screen = scoreboard.screens[0];
  const surface = screen.material;
  const printed = () => fillText.mock.calls.flatMap(([label]) => String(label).split(/\s+/));
  return { scoreboard, screen, surface, texture: surface.map!, fillText, printed };
};

const deck = ['XS', 'SM', 'MD', 'XL'];
const room = (cards: (string | null)[], revealed = false): RoomState => ({
  code: '1234567890', gameName: 'Test room', version: 1, round: 1, story: '', deck, revealed,
  playerId: 1, hostId: 1, yourVote: cards[0],
  players: cards.map((vote, i) => ({ id: i + 1, name: 'Player ' + i, hasVoted: vote !== null, vote })),
});

it('offers a confetti target on all four sides but none above or below the scoreboard', () => {
  const { scoreboard, texture } = setup();
  onTestFinished(scoreboard.dispose);
  scoreboard.board.updateMatrixWorld();
  const center = scoreboard.board.getWorldPosition(new Vector3());
  const hit = (offset: Vector3) => {
    const ray = new Raycaster(center.clone().add(offset), offset.clone().normalize().negate());
    return ray.intersectObjects(scoreboard.screens, false).length > 0;
  };
  // A decorative upper or lower panel must not display the vote texture either.
  const printedFaces: Mesh[] = [];
  scoreboard.board.traverse(object => {
    if (object instanceof Mesh && object.material.map === texture) printedFaces.push(object);
  });
  expect(printedFaces).toHaveLength(1);
  expect(printedFaces[0]).toBe(scoreboard.screens[0]);
  for (const sign of [-1, 1]) {
    expect(hit(new Vector3(2 * sign, 0, 0))).toBe(true);
    expect(hit(new Vector3(0, 0, 2 * sign))).toBe(true);
    expect(hit(new Vector3(0, 2 * sign, 0))).toBe(false);
  }
});

it('updates the count without printing private cards or repainting on a changed hidden choice', () => {
  const { scoreboard, texture, printed, fillText } = setup();
  onTestFinished(scoreboard.dispose);
  scoreboard.update(room(['XS', null]));
  expect(printed().join('')).toContain('1/2');
  expect(printed().filter(word => deck.includes(word))).toEqual([]);
  fillText.mockClear();
  const version = texture.version;
  scoreboard.update(room(['XL', null]));
  expect(texture.version).toBe(version);
  scoreboard.update(room(['XL', 'SM']));
  expect(texture.version).toBeGreaterThan(version);
  expect(printed().join('')).toContain('2/2');
  expect(printed().filter(word => deck.includes(word))).toEqual([]);
});

it('cycles through revealed groups and clears the results when a new round opens', () => {
  const { scoreboard, printed, fillText } = setup();
  onTestFinished(scoreboard.dispose);
  const start = 100;
  vi.spyOn(performance, 'now').mockReturnValue(start);
  scoreboard.update(room(deck, true));
  const interval = scoreboard.tick(start, true);
  expect(Number.isFinite(interval)).toBe(true);
  expect(interval).toBeGreaterThan(0);
  const groups = () => printed().filter(word => deck.includes(word));
  expect(groups()).toEqual(deck.slice(0, 3));
  fillText.mockClear();
  scoreboard.tick(start + interval, false);
  expect(groups()).toEqual(deck.slice(3));
  fillText.mockClear();
  scoreboard.update({ ...room([null, null, null, null]), round: 2 });
  expect(scoreboard.tick(start + 2 * interval, true)).toBe(Infinity);
  expect(fillText).toHaveBeenCalled();
  expect(groups()).toEqual([]);
});

it('detaches the scoreboard and releases each shared display resource once', () => {
  const { scoreboard, screen, surface, texture } = setup();
  new Scene().add(scoreboard.board);
  const releases = [screen.geometry, surface, texture].map(resource => vi.spyOn(resource, 'dispose'));
  scoreboard.dispose();
  expect(scoreboard.board.parent).toBeNull();
  releases.forEach(release => expect(release).toHaveBeenCalledOnce());
});

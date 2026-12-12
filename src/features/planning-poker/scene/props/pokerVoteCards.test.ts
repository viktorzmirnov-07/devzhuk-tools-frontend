import { InstancedMesh, Scene, Texture } from 'three';
import { afterEach, expect, it, onTestFinished, vi } from 'vitest';
import { releaseMeshes } from '../materials/pokerMaterials';
import { createVoteCards } from './pokerPlayingPieces';

afterEach(() => vi.restoreAllMocks());

const table = () => {
  const scene = new Scene();
  const back = new Texture();
  const fillText = vi.fn();
  const noop = () => {};
  // Only the canvas drawing API is simulated. Three generates the real geometry and instance buffers.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    fillRect: noop, strokeRect: noop, save: noop, translate: noop, scale: noop, restore: noop, fillText,
    measureText: () => ({ actualBoundingBoxLeft: 0, actualBoundingBoxRight: 80,
      actualBoundingBoxAscent: 100, actualBoundingBoxDescent: 5 }),
  } as unknown as CanvasRenderingContext2D);
  const deck = createVoteCards(scene, back);
  const stock = scene.getObjectByName('Vote card backs') as InstancedMesh;
  return { scene, deck, stock, back, fillText };
};

it('batches a full face-down table without printing estimates and uploads only the remaining cards', () => {
  const { scene, deck, stock, fillText } = table();
  onTestFinished(() => { deck.dispose(); releaseMeshes(scene); });
  const cards = Array.from({ length: 32 }, () => deck.make());
  deck.update();
  expect(stock.visible).toBe(false);
  for (const [index, card] of cards.entries()) {
    card.visible = true;
    card.position.x = index;
    deck.print(card, null, false);
  }
  deck.update();
  expect(stock.visible).toBe(true);
  expect(stock.count).toBe(32);
  expect(scene.children).toHaveLength(1);
  expect(fillText).not.toHaveBeenCalled();

  for (const card of cards.slice(0, -1)) card.visible = false;
  deck.update();
  expect(stock.count).toBe(1);
  expect(stock.instanceMatrix.updateRanges).toEqual([{ start: 0, count: 16 }]);
  expect(stock.instanceMatrix.array.slice(0, 16)).toEqual(new Float32Array(cards[31].matrix.elements));
});

it('shares prints by value and outlier status, tracks flips, and hides stale faces in a new round', () => {
  const { scene, deck, stock, fillText } = table();
  onTestFinished(() => { deck.dispose(); releaseMeshes(scene); });
  const a = deck.make(), b = deck.make(), c = deck.make();
  a.visible = b.visible = c.visible = true;
  deck.print(a, '5', false);
  deck.print(b, '5', false);
  deck.print(c, '13', true);
  deck.update();
  const shared = a.print!, highlighted = c.print!;
  expect(b.print).toBe(shared);
  expect(shared.count).toBe(2);
  expect(highlighted.count).toBe(1);
  expect(fillText.mock.calls.map(([value]) => value)).toEqual(['5', '13']);

  a.visible = false;
  b.position.set(1, .2, -.5);
  b.rotation.x = Math.PI / 3;
  deck.print(c, '13', false);
  deck.update();
  expect(c.print).not.toBe(highlighted);
  expect(highlighted.visible).toBe(false);
  expect(shared.count).toBe(1);
  expect(shared.instanceMatrix.array.slice(0, 16)).toEqual(stock.instanceMatrix.array.slice(0, 16));
  expect(shared.instanceMatrix.array.slice(0, 16)).toEqual(new Float32Array(b.matrix.elements));

  deck.print(b, null, false);
  deck.print(c, null, false);
  deck.update();
  expect(scene.children.filter(child => child.visible)).toEqual([stock]);
  deck.print(c, '13', true);
  deck.update();
  expect(c.print).toBe(highlighted);
  expect(highlighted.visible).toBe(true);
  expect(fillText).toHaveBeenCalledTimes(3);
});

it('releases instance buffers and leaves shared geometry and textures to the scene cleanup', () => {
  const { scene, deck, back, stock } = table();
  const a = deck.make(), b = deck.make();
  deck.print(a, '?', false);
  deck.print(b, '8', true);
  const buffers = [stock, a.print!, b.print!].map(batch => vi.spyOn(batch, 'dispose'));
  const faceGeometry = vi.spyOn(a.print!.geometry, 'dispose');
  const texture = vi.spyOn(back, 'dispose');
  deck.dispose();
  for (const dispose of buffers) expect(dispose).toHaveBeenCalledOnce();
  expect(faceGeometry).not.toHaveBeenCalled();
  expect(texture).not.toHaveBeenCalled();
  releaseMeshes(scene);
  expect(faceGeometry).toHaveBeenCalledOnce();
  expect(texture).toHaveBeenCalledOnce();
});

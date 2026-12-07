import { expect, it } from 'vitest';
import { archivedChipLimit, chipDiameter, chipThickness, createPotLayout, recentChipLimit, type PotChipPose } from './pokerPlayingPieces';

const capacity = recentChipLimit + archivedChipLimit;
const distance = (a: PotChipPose, b: PotChipPose) => Math.hypot(a.x - b.x, a.z - b.z);

it('forms a low mound with distinct offsets, varied turns, and support under every chip', () => {
  for (const seed of ['1', '42', '77F623', '4281734124']) {
    const layout = createPotLayout(seed);
    const poses = Array.from({ length: capacity }, (_, i) => layout.toss(i + 1));
    expect(new Set(poses.map(p => p.x + ',' + p.z)).size).toBe(capacity);
    expect(new Set(poses.map(p => p.yaw)).size).toBeGreaterThan(100);
    expect(poses.some(p => p.tilt > 0)).toBe(true);
    expect(poses.filter(p => p.y > chipThickness).length).toBeGreaterThan(capacity / 2);
    for (const [i, p] of poses.entries()) {
      expect(Math.hypot(p.x, p.z) + chipDiameter / 2).toBeLessThan(.20);
      expect(p.y).toBeLessThan(.09);
      const underneath = poses.slice(0, i).filter(q => distance(p, q) < chipDiameter);
      if (p.tilt) {
        expect(underneath).toHaveLength(1);
        expect(underneath[0].y).toBeCloseTo(chipThickness / 2);
        const lowEdge = p.y - chipDiameter / 2 * Math.sin(p.tilt) - chipThickness / 2 * Math.cos(p.tilt);
        expect(lowEdge).toBeCloseTo(0, 8);
        expect(distance(p, underneath[0]) * Math.tan(p.tilt)).toBeCloseTo(chipThickness, 8);
      } else if (p.y <= chipThickness / 2) {
        expect(underneath).toHaveLength(0);
      } else {
        expect(underneath.every(q => !q.tilt && q.y <= p.y - chipThickness + 1e-8)).toBe(true);
        expect(underneath.some(q => Math.abs(q.y + chipThickness - p.y) < 1e-8 &&
          distance(p, q) < chipDiameter / 2)).toBe(true);
      }
    }
  }
});

it('gives every seat an independent landing spot beside the mound with space for the cards and dealer', () => {
  const layout = createPotLayout('4281734124');
  const occupied = Array.from({ length: capacity }, (_, i) => layout.toss(i + 1));
  for (let slot = 0; slot < 32; slot++) {
    const vote = layout.vote(slot);
    expect(vote.y).toBe(chipThickness / 2);
    expect(Math.abs(vote.x) + chipDiameter / 2).toBeLessThan(.51);
    expect(Math.abs(vote.z) + chipDiameter / 2).toBeLessThan(.23);
    expect(occupied.every(p => distance(p, vote) >= chipDiameter)).toBe(true);
    occupied.push(vote);
  }
  expect(distance(layout.vote(0), layout.toss(1))).toBeLessThan(.10);
  expect(distance(layout.vote(1), layout.toss(1))).toBeLessThan(.10);
});

it('rebuilds the same poses after a late join and keeps surviving chips in place across event-window rollovers', () => {
  const live = createPotLayout('3011511A81'), refreshed = createPotLayout('3011511A81');
  for (const total of [1, 2, 96, 97, 124, 125, 248, 1000003]) {
    const visible = new Set<PotChipPose>();
    const first = Math.max(1, total - capacity + 1);
    for (let id = first; id <= total; id++) {
      expect(live.toss(id)).toEqual(refreshed.toss(id));
      visible.add(live.toss(id));
    }
    expect(visible.size).toBe(Math.min(total, capacity));
    if (total >= capacity) {
      for (let id = 1; id <= capacity; id++) expect(visible.has(live.toss(id))).toBe(true);
      expect(live.toss(total + 1)).toBe(live.toss(first));
    }
  }
  for (const slot of [31, 1, 2, 0]) expect(live.vote(slot)).toEqual(refreshed.vote(slot));
  expect(live.toss(7)).not.toEqual(createPotLayout('3B11511A81').toss(7));
});

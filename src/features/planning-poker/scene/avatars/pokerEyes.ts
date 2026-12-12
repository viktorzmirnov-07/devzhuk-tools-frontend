import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, type MeshStandardMaterial } from 'three';
import type { PreviewAppearance } from '../../model/pokerPreviewAppearance';

// Fit a shallow patch to each cheek in the head socket's millimetre coordinates.
// The lids meet along a curve and clip the iris as they close. The eyes, lashes
// and highlights still share one draw and the existing face material.
export const makeEyes = (model: PreviewAppearance['model'], skin: string, material: MeshStandardMaterial) => {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const normals: number[] = [];
  const lashes = new Color('#40282a');
  const lowerLid = new Color(skin).lerp(lashes, .36);
  const white = new Color('#f8ebd9'), shade = new Color('#bfaa9d');
  const depth = model === 'regular' ? 114 : 109.5;
  const halfHeight = model === 'regular' ? 12 : 10.8;
  const segments = 16;
  // Store the open outline once. Only the moving vertices need updating.
  const vertices: { side: number; x: number; y: number; layer: number; iris: boolean }[] = [];
  for (const side of [-1, 1]) {
    const vertex = (x: number, y: number, layer: number, color: Color, iris = false) => {
      vertices.push({ side, x, y, layer, iris });
      positions.push(0, 0, 0);
      normals.push(side * (.21 + x * .014), y * .022, 1);
      colors.push(color.r, color.g, color.b);
    };
    const quad = (a: number, b: number, c: number, d: number) => {
      if (side > 0) indices.push(a, b, c, c, b, d);
      else indices.push(a, c, b, c, d, b);
    };
    for (let i = 0; i <= segments; i++) {
      const u = 2 * i / segments - 1;
      const n = vertices.length;
      // Vertical coordinates for the lid strips are fractions of the opening.
      vertex(25 * u, 0, -1.3, lowerLid);
      vertex(25 * u, 0, 0, lowerLid);
      vertex(25 * u, 0, 0, white);
      vertex(25 * u, .68, 0, white);
      vertex(25 * u, 1, 0, shade);
      vertex(25 * u, 1, 1, lashes);
      vertex(25 * u, 1, 1 + (model === 'regular' ? 3.2 : 2.6), lashes);
      if (i) for (const j of [0, 2, 3, 5]) quad(n - 7 + j, n + j, n - 6 + j, n + j + 1);
    }

    const dark = new Color('#302122'), pupil = new Color('#201921');
    const upper = new Color('#49302a'), lower = new Color('#b27841');
    // Concentric rings give the iris a dark rim and a warm lower half.
    const disc = (x: number, y: number, layer: number, centre: Color, rings: [number, Color | null][]) => {
      const pivot = vertices.length;
      vertex(x, y, layer, centre, true);
      for (let i = 0; i < segments; i++) {
        const angle = 2 * Math.PI * i / segments;
        const c = Math.cos(angle), s = Math.sin(angle);
        const n = vertices.length;
        for (const [radius, color] of rings)
          vertex(x + radius * c, y + radius * s, layer, color ?? upper.clone().lerp(lower, .5 - s * .5), true);
        const next = i === segments - 1 ? pivot + 1 : n + rings.length;
        if (side > 0) indices.push(pivot, n, next);
        else indices.push(pivot, next, n);
        for (let j = 0; j < rings.length - 1; j++) {
          quad(n + j, n + j + 1, next + j, next + j + 1);
        }
      }
    };
    disc(-1.6, 1.4, .45, pupil, [[7.6, pupil], [8, null], [11.4, null], [11.8, dark], [13.4, dark]]);
    disc(-1.6 - 3.7 * side, 4.6, .85, white, [[2.5, white]]);
  }
  const geometry = new BufferGeometry();
  const points = new BufferAttribute(new Float32Array(positions), 3).setUsage(DynamicDrawUsage);
  geometry.setAttribute('position', points);
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  geometry.normalizeNormals();
  geometry.setIndex(indices);
  const mesh = new Mesh(geometry, material);
  mesh.name = 'Eyes';
  mesh.position.y = .107;
  mesh.receiveShadow = true;
  let lastBlink = -1, lastX = 0, lastY = 0;
  const pose = (blink: number, gazeX: number, gazeY: number) => {
    if (blink === lastBlink && gazeX === lastX && gazeY === lastY) return;
    lastBlink = blink;
    lastX = gazeX;
    lastY = gazeY;
    for (let i = 0; i < vertices.length; i++) {
      const v = vertices[i];
      const x = v.x + (v.iris ? v.side * gazeX : 0);
      const u = x / 25, arch = (1 - u * u) * (1 + .45 * u * u);
      const bottom = u * .8 - arch * (8.8 - 3 * blink);
      const top = bottom + arch * (halfHeight + 8.8) * (1 - blink);
      const y = v.iris ? Math.min(top, Math.max(bottom, v.y + gazeY))
        : bottom + (top - bottom) * v.y + Math.max(0, v.layer - 1) * (1 + u * .35) + Math.min(0, v.layer);
      const z = depth - .21 * x + .37 * y + 4.8 * arch + Math.min(1, Math.max(0, v.layer));
      points.setXYZ(i, v.side * (41 + x) * .001, y * .001, z * .001);
    }
    points.needsUpdate = true;
  };
  pose(0, 0, 0);
  return { mesh, pose };
};

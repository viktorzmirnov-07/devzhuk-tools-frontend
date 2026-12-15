import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Float32BufferAttribute,
  Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, ShaderMaterial, SphereGeometry, TubeGeometry, Vector3,
} from 'three';
import { Sculpture, type Point } from '../avatars/pokerPreviewAccessories';
import type { ChristmasClock } from './pokerChristmas';

export const crimson = '#ce1431', gold = '#ffb537', ivory = '#fff2d7', spruce = '#087151';
const ball = new SphereGeometry(1, 8, 6), berry = new SphereGeometry(1, 5, 3);
const block = new BoxGeometry(), cap = new CylinderGeometry(.8, 1, 1, 6);
const bulbs = ['#ffb43e', '#ffdd89', '#ff4625', '#ffbe52', '#ffe4ac', '#46e0af', '#ffbd52'];

// Reuse the two striped shapes across the tree and the candy jar. The
// stripes follow the tube round the bend, with icing on both exposed ends.
const canes = new Map<string, BufferGeometry>();
const stripedCane = (colour: string) => {
  const cached = canes.get(colour);
  if (cached) return cached;
  const path = new CatmullRomCurve3([
    new Vector3(0, 0, 0), new Vector3(0, .54, 0), new Vector3(0, .80, 0),
    new Vector3(.045, .91, 0), new Vector3(.15, .955, 0),
    new Vector3(.25, .915, 0), new Vector3(.30, .82, 0), new Vector3(.30, .76, 0),
  ]);
  const tube = new TubeGeometry(path, 35, .048, 6);
  const uv = tube.attributes.uv;
  const colors = new Float32Array(uv.count * 3);
  const stripe = new Color(colour), cream = new Color(ivory);
  for (let i = 0; i < uv.count; i++) {
    const phase = (uv.getX(i) * 7 + uv.getY(i)) % 1;
    (phase < .5 ? stripe : cream).toArray(colors, i * 3);
  }
  tube.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const cane = new Sculpture();
  cane.shape(tube, colour);
  tube.dispose();
  for (const t of [0, 1]) cane.shape(berry, ivory, path.getPoint(t).toArray(), [.048,.044,.048]);
  const geometry = cane.finishGeometry();
  canes.set(colour, geometry);
  return geometry;
};

// Soft contact under the presents and sweets, including when the scene's
// only shadow-casting light is outside the window.
export const contactShade = (spots: number[][]) => {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  for (const [cx, cz, w, d] of spots) {
    const centre = positions.length / 3;
    positions.push(cx, 0, cz);
    colors.push(.01,.003,.002,.76);
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      positions.push(cx + Math.sin(a) * w, 0, cz + Math.cos(a) * d);
      colors.push(.01,.003,.002,0);
      indices.push(centre, centre + 1 + i, centre + 1 + (i + 1) % 16);
    }
  }
  const plane = new BufferGeometry();
  plane.setAttribute('position', new Float32BufferAttribute(positions, 3));
  plane.setAttribute('color', new Float32BufferAttribute(colors, 4));
  plane.setIndex(indices);
  const mesh = new Mesh(plane, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  mesh.position.y = .0015;
  mesh.raycast = () => {};
  return mesh;
};

// Bake each fixture in its own local space. One mesh holds the ornaments
// and one holds all the glowing bulbs, independent of the number of lamps.
export class Trimmings extends Sculpture {
  private centres: number[] = [];
  private corners: number[] = [];
  private colours: number[] = [];
  private indices: number[] = [];

  box(at: Point, size: Point, tint: string, turn: Point = [0, 0, 0]) {
    this.shape(block, tint, at, size, turn);
  }

  override oval(at: Point, size: Point, tint: string, turn: Point = [0, 0, 0]) {
    this.shape(ball, tint, at, size, turn);
  }

  bead(at: Point, radius: number, tint: string) {
    this.shape(radius < .031 ? berry : ball, tint, at, [radius, radius, radius]);
  }

  bauble([x, y, z]: Point, radius: number, tint: string) {
    this.bead([x, y, z], radius, tint);
    this.shape(cap, gold, [x, y + radius, z], [radius * .33, radius * .37, radius * .33]);
    this.bead([x - radius * .36, y + radius * .50, z + radius * .76], radius * .15, ivory);
  }

  light(at: Point, radius: number, colour = bulbs[(this.indices.length / 6) % bulbs.length]) {
    const first = this.centres.length / 3;
    const tint = new Color(colour);
    for (const [x, y] of [[-1,-1], [1,-1], [1,1], [-1,1]]) {
      this.centres.push(...at);
      this.corners.push(x, y, radius);
      this.colours.push(tint.r, tint.g, tint.b);
    }
    this.indices.push(first, first+1, first+2, first, first+2, first+3);
  }

  bow([x, y, z]: Point, size: number, colour = crimson) {
    for (const side of [-1, 1]) {
      this.shape(ball, colour, [x + side * size * .51, y + size * .14, z],
        [size * .52, size * .35, size * .22], [0, 0, side * .27]);
      this.box([x + side * size * .40, y - size * .52, z - .035 * size],
        [size * .37, size * 1.26, size * .07], colour, [0, 0, side * .48]);
    }
    this.bead([x, y, z + .14 * size], size * .26, colour);
  }

  cane(at: Point, height: number, turn: Point, colour = crimson) {
    this.shape(stripedCane(colour), colour, at, [height, height, height], turn);
  }

  assemble(name: string, clock: ChristmasClock, roughness = .48) {
    const group = new Group();
    group.name = name;
    const solids = this.finish(new MeshStandardMaterial({ vertexColors: true, roughness, metalness: .08 }));
    solids.castShadow = false;
    group.add(solids);
    if (this.indices.length) {
      const geo = new BufferGeometry();
      geo.setAttribute('position', new Float32BufferAttribute(this.centres, 3));
      geo.setAttribute('corner', new Float32BufferAttribute(this.corners, 3));
      geo.setAttribute('tint', new Float32BufferAttribute(this.colours, 3));
      geo.setIndex(this.indices);
      const glow = new Mesh(geo, new ShaderMaterial({
        uniforms: { seconds: clock },
        transparent: true, depthWrite: false, toneMapped: false, blending: AdditiveBlending,
        vertexShader: `
          attribute vec3 corner, tint;
          uniform float seconds;
          varying vec2 at;
          varying vec3 colour;
          varying float brightness;
          void main() {
            at = corner.xy;
            colour = tint;
            brightness = .76 + .14*sin(seconds * 2.1 + dot(position,vec3(32.,47.,51.)));
            vec4 view = modelViewMatrix * vec4(position,1.);
            float radius = corner.z * length(modelViewMatrix[0].xyz);
            view.xyz += vec3(corner.xy * 5., .55) * radius;
            gl_Position = projectionMatrix * view;
          }`,
        fragmentShader: `
          varying vec2 at;
          varying vec3 colour;
          varying float brightness;
          void main() {
            float d = length(at);
            float core = 1. - smoothstep(.08,.23,d);
            float halo = pow(max(1. - d,0.),3.);
            gl_FragColor = vec4(mix(colour,vec3(1.,.89,.56),core*.49), (core + halo*.51) * brightness);
            #include <colorspace_fragment>
          }`,
      }));
      glow.name = 'Fairy lights';
      glow.raycast = () => {};
      group.add(glow);
    }
    return group;
  }
}

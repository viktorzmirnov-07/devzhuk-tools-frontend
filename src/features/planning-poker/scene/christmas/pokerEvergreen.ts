import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from 'three';
import type { Sculpture } from '../avatars/pokerPreviewAccessories';

const up = new Vector3(0, 1, 0);
const needles = ['#0d513d', '#176447', '#126047', '#1e7651', '#217054', '#114934'].map(hex => new Color(hex));

// Folded sprays have a dark underside, a central ridge and brighter new
// growth at the tips. They share vertices and form one indexed mesh.
export class Evergreen {
  private vertices: number[] = [];
  private tints: number[] = [];
  private triangles: number[] = [];
  private seed = 173;

  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  private spray(base: Vector3, tip: Vector3, width: number, face: Vector3) {
    const axis = tip.clone().sub(base);
    const side = new Vector3().crossVectors(axis, face).normalize().multiplyScalar(width);
    const middle = base.clone().lerp(tip, .46);
    const shade = needles[Math.floor(this.random() * needles.length)];
    const vertex = (p: Vector3, light: number) => {
      this.vertices.push(p.x, p.y, p.z);
      this.tints.push(shade.r * light, shade.g * light, shade.b * light);
    };
    const index = this.vertices.length / 3;
    vertex(base, .39);
    vertex(middle.clone().add(side), .84);
    vertex(tip, 1.38);
    vertex(middle.clone().sub(side), .88);
    vertex(middle.clone().addScaledVector(face, width * .72), 1.15);
    for (let i = 0; i < 4; i++) {
      const a = index + i, b = index + (i + 1) % 4;
      this.triangles.push(a, b, index + 4);
    }
    // Close the underside of branches seen from a seat. Sprigs fastened
    // flat to a wall only need their four front facets.
    if (face === up) this.triangles.push(index + 2, index + 1, index, index + 3, index + 2, index);
  }

  branch(y: number, radius: number, angle: number, width: number) {
    const out = new Vector3(Math.sin(angle), 0, Math.cos(angle));
    const cross = new Vector3(out.z, 0, -out.x);
    const start = new Vector3(0, y + .12 + radius * .34, 0);
    const end = out.clone().multiplyScalar(radius);
    end.y = y;
    this.spray(start, end, width, up);
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const t = .25 + i * .143;
        const base = start.clone().lerp(end, t);
        const tip = start.clone().lerp(end, t + .20 + this.random() * .09);
        tip.addScaledVector(cross, sign * width * (1.24 - t * .72) * (.81 + this.random() * .38));
        tip.y -= .02 + this.random() * .075;
        this.spray(base, tip, width * (.58 - .24 * t), up);
      }
    }
  }

  // Sprigs along a wreath or swag point back along its wire, fanning out
  // from the wall so a side view has as much depth as the front.
  swag(centre: Vector3, tangent: Vector3, size: number) {
    const across = new Vector3(-tangent.y, tangent.x, 0);
    const front = new Vector3(0, 0, 1);
    for (let i = -2; i <= 2; i++) {
      const tip = centre.clone().addScaledVector(tangent, size * (1.1 + .67 * this.random()))
        .addScaledVector(across, size * (i * .50 + this.random() * .32 - .16));
      tip.z += size * (.85 - .35 * Math.abs(i) + this.random() * .27);
      this.spray(centre, tip, size * .39, front);
    }
  }

  addTo(target: Sculpture) {
    const mesh = new BufferGeometry();
    mesh.setAttribute('position', new Float32BufferAttribute(this.vertices, 3));
    mesh.setAttribute('color', new Float32BufferAttribute(this.tints, 3));
    mesh.setIndex(this.triangles);
    mesh.computeVertexNormals();
    target.shape(mesh, '#fff');
    mesh.dispose();
  }
}

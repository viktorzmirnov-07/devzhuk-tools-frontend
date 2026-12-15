import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { Sculpture } from '../avatars/pokerPreviewAccessories';

// Use the same folded velvet and fur trim on the dealer and on both player rigs.
export const sculptSantaHat = (hat: Sculpture, forwardAngle = 0) => {
  const ivory = '#fff2d7';
  // Cross sections turn with the fold and narrow towards the tassel.
  const sections = [
    [0,.185,.113,.144,0], [0,.237,.11,.134,.05], [.006,.285,.096,.106,.19],
    [.032,.345,.073,.079,.56], [.081,.373,.057,.061,1.20],
    [.14,.368,.039,.046,2.02], [.179,.323,.024,.026,2.69], [.19,.28,.008,.01,3],
  ];
  const pos: number[] = [], indices: number[] = [];
  const segments = 32;
  sections.forEach(([cx, cy, rx, rz, tilt], ring) => {
    // Ease the tip toward the face for the side seats. Keep the oval brim fitted.
    const turn = forwardAngle * Math.min(1, ring / 4);
    const cos = Math.cos(turn), sin = Math.sin(turn);
    for (let j = 0; j < segments; j++) {
      const a = j * Math.PI * 2 / segments;
      const fold = 1 + .025 * Math.sin(7 * a + ring * .35);
      const x = rx * Math.sin(a) * fold;
      const lateral = cx + x * Math.cos(tilt), depth = rz * Math.cos(a) * fold;
      pos.push(lateral * cos - depth * sin, cy - x * Math.sin(tilt), .012 + depth * cos + lateral * sin);
      if (!ring) continue;
      const p = ring * segments + j, q = ring * segments + (j + 1) % segments;
      indices.push(p - segments, q - segments, p, q - segments, q, p);
    }
  });
  const velvet = new BufferGeometry();
  velvet.setAttribute('position', new Float32BufferAttribute(pos, 3));
  velvet.setIndex(indices);
  velvet.computeVertexNormals();
  hat.shape(velvet, '#e41529');
  velvet.dispose();
  hat.profile([[.083,.155],[.108,.151],[.121,.159],[.126,.179],[.124,.202],[.116,.212],[.093,.214]],
    ivory, [0,0,.012], [1,1,1.243]);
  hat.oval([.19 * Math.cos(forwardAngle),.274,.012 + .19 * Math.sin(forwardAngle)], [.046,.046,.046], ivory);
};

import { Color, DoubleSide, DynamicDrawUsage, InstancedMesh, MathUtils, MeshBasicMaterial, Object3D, PlaneGeometry } from 'three';
import { scoreboardTop, scoreboardWidth, scoreboardZ } from '../props/pokerScoreboard';
import { feltHeight } from '../environment/pokerFurniture';

const duration = 4000;
const foil = [0xffc460, 0x54dbc3, 0xf67467, 0xb9a1f7, 0xffecb2];

/** Two bursts from the corners of the scoreboard. Absolute time keeps late polls in sync. */
export const createConfetti = () => {
  const mesh = new InstancedMesh(new PlaneGeometry(.033, .064), new MeshBasicMaterial({
    side: DoubleSide, toneMapped: false,
  }), 112);
  mesh.name = 'Scoreboard confetti';
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.raycast = () => {};
  const pose = new Object3D(), tint = new Color();
  const pieces = Array.from({ length: mesh.count }, (_, i) => {
    mesh.setColorAt(i, tint.setHex(foil[i % foil.length]));
    return {
      side: i % 2 ? 1 : -1,
      delay: (i % 7) * .028 + (i % 4 >= 2 ? .4 : 0),
      phase: i * 2.39996, speed: .65 + (i % 11) * .08,
    };
  });
  let started = -Infinity;
  return {
    mesh,
    start(at: number) { started = at; },
    update(now: number, reduced: boolean) {
      // A room update can arrive just after this frame's rAF timestamp.
      const age = Math.max(0, now - started);
      mesh.visible = age < duration;
      if (!mesh.visible) return Infinity;
      for (const [i, { side, delay, phase, speed }] of pieces.entries()) {
        const t = Math.max(0, (reduced ? 1.15 : age / 1000) - delay);
        const drift = 1 - Math.exp(-2 * t);
        const x = side * (scoreboardWidth * .5 + drift * (.16 + .7 * Math.sin(phase))) + .12 * Math.sin(5 * t + phase) * drift;
        const z = scoreboardZ + .6 + drift * (.8 + .5 * Math.cos(phase)) + .14 * Math.sin(4 * t + phase) * drift;
        const y = scoreboardTop - .26 + .8 * drift - t * speed;
        const scale = MathUtils.smoothstep(t, 0, .08) * MathUtils.smoothstep(y, feltHeight + .07, feltHeight + .55);
        pose.position.set(x, y, z);
        pose.rotation.set(phase + 6 * t, 3 * t + phase, t * 5 * speed);
        pose.scale.setScalar(scale);
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      return duration - age;
    },
    dispose() {
      mesh.removeFromParent();
      mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
};

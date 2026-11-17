import {
  CanvasTexture, CapsuleGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial,
  SphereGeometry, SRGBColorSpace, Vector3,
} from 'three';
import type { BufferGeometry, Object3D } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { pokerSurface } from './pokerMaterials';

export type PokerMood = 'thinking' | 'ready' | 'revealed';
export type PokerAvatar = Group & {
  body: Group;
  setColor: (color: number) => void;
  setMood: (mood: PokerMood) => void;
  setDeparture: (progress: number) => void;
  resetPose: () => void;
};

/** A colored helmet and an expressive curved face remain recognizable from every seat. */
export function makePokerAvatar(parent: Object3D, color: number): PokerAvatar {
  const seatedLift = .45;
  const avatar = new Group() as PokerAvatar;
  const chair = new Group();
  const body = new Group();
  avatar.body = body;
  avatar.add(chair, body);
  parent.add(avatar);

  const shell = new MeshStandardMaterial({ color: 0xe8e1d5, roughness: .33, metalness: .12 });
  const accent = new MeshStandardMaterial({ color, roughness: .31, metalness: .22 });
  const joints = new MeshStandardMaterial({ color: 0x303136, roughness: .65, metalness: .1 });
  const upholstery = pokerSurface('leather', 0x815438, 2);
  const chairMetal = new MeshStandardMaterial({ color: 0x85878b, roughness: .28, metalness: .7 });

  const face = document.createElement('canvas');
  face.width = 512;
  face.height = 320;
  const context = face.getContext('2d');
  if (!context) throw new Error('Unable to draw poker avatars');
  const faceTexture = new CanvasTexture(face);
  faceTexture.colorSpace = SRGBColorSpace;
  const visor = new MeshStandardMaterial({
    map: faceTexture, emissiveMap: faceTexture, emissive: 0xffffff,
    emissiveIntensity: .18, roughness: .2, metalness: .16,
  });

  function part(geometry: BufferGeometry, surface: MeshStandardMaterial, x: number, y: number, z: number, group = body) {
    const object = new Mesh(geometry, surface);
    object.position.set(x, y, z);
    object.castShadow = object.receiveShadow = true;
    group.add(object);
    return object;
  }
  const rounded = (w: number, h: number, d: number, radius: number) => new RoundedBoxGeometry(w, h, d, 4, radius);
  const sphere = new SphereGeometry(1, 28, 20);
  const limbGeometry = new CapsuleGeometry(.075, .10, 6, 16);
  const up = new Vector3(0, 1, 0);
  const direction = new Vector3();
  function segment(object: Mesh, start: Vector3, end: Vector3, thickness = 1) {
    direction.subVectors(end, start);
    object.position.copy(start).add(end).multiplyScalar(.5);
    object.scale.set(thickness, direction.length() / .25, thickness);
    object.quaternion.setFromUnitVectors(up, direction.normalize());
  }

  // A low, comfortable swivel chair leaves the colored helmet and suit unobstructed.
  part(new CylinderGeometry(.31, .34, .075, 32), upholstery, 0, .0125, -.035, chair);
  part(new CylinderGeometry(.07, .085, .75, 20), chairMetal, 0, .425, -.035, chair);
  part(rounded(.64, .16, .53, .075), upholstery, 0, .875, -.04, chair);
  part(rounded(.64, .36, .15, .07), upholstery, 0, 1.07, -.285, chair);

  part(rounded(.35, .19, .29, .085), joints, 0, .60, .025);
  part(rounded(.46, .44, .34, .15), shell, 0, .87, .025);
  part(rounded(.28, .27, .035, .055), accent, 0, .88, .201);
  part(new CylinderGeometry(.10, .12, .10, 20), joints, 0, 1.125, .025);
  const helmet = part(sphere, accent, 0, 1.43, .015);
  helmet.scale.set(.365, .31, .30);
  const faceBezel = part(new SphereGeometry(1, 40, 24, Math.PI * .20, Math.PI * .60, Math.PI * .235, Math.PI * .53),
    shell, 0, 1.43, .015);
  faceBezel.scale.set(.372, .317, .307);
  const facePanel = part(new SphereGeometry(1, 40, 24, Math.PI * .24, Math.PI * .52, Math.PI * .275, Math.PI * .45),
    visor, 0, 1.43, .015);
  facePanel.scale.set(.377, .322, .312);
  for (const side of [-1, 1]) {
    const ear = part(sphere, shell, side * .355, 1.43, .015);
    ear.scale.set(.046, .105, .11);
  }

  const limbs = [-1, 1].map(side => {
    const shoulder = part(sphere, shell, side * .27, 1.015, .035);
    shoulder.scale.setScalar(.095);
    const upperArm = part(limbGeometry, accent, 0, 0, 0);
    const forearm = part(limbGeometry, shell, 0, 0, 0);
    const hand = part(rounded(.15, .15, .15, .07), accent, 0, 0, 0);
    const thigh = part(limbGeometry, joints, 0, 0, 0);
    const knee = part(sphere, joints, 0, 0, 0);
    knee.scale.setScalar(.085);
    const shin = part(limbGeometry, shell, 0, 0, 0);
    const foot = part(rounded(.18, .15, .26, .07), joints, 0, 0, 0);
    return {
      side, upperArm, forearm, hand, thigh, knee, shin, foot,
      shoulder: new Vector3(side * .27, 1.015, .035),
      elbow: new Vector3(), palm: new Vector3(), hip: new Vector3(side * .14, .64, .025),
      kneePoint: new Vector3(), ankle: new Vector3(),
    };
  });

  function pose(stand: number, stride: number, strength: number) {
    for (const limb of limbs) {
      const { side, elbow, palm, kneePoint, ankle } = limb;
      const step = Math.sin(stride + (side < 0 ? Math.PI : 0)) * strength;
      // Rest hands at the felt while seated, then lower them naturally when walking.
      elbow.set(side * .33, .96 - .16 * stand, .32 - .285 * stand - step * .06);
      palm.set(side * (.28 + .025 * stand), .94 - .34 * stand, .62 - .58 * stand - step * .16);
      segment(limb.upperArm, limb.shoulder, elbow);
      segment(limb.forearm, elbow, palm);
      limb.hand.position.copy(palm);
      limb.hand.rotation.set(-.12 * step, 0, side * -.1);

      kneePoint.set(side * .14, .18 - .12 * stand + Math.max(0, step) * .025, .27 - .235 * stand + step * .075);
      ankle.set(side * .14, .13 - seatedLift - .145 * stand + Math.max(0, step) * .075, .245 - .23 * stand + step * .16);
      segment(limb.thigh, limb.hip, kneePoint, 1.2);
      limb.knee.position.copy(kneePoint);
      segment(limb.shin, kneePoint, ankle, 1.1);
      limb.foot.position.copy(ankle).add(new Vector3(0, -.075, .06));
      limb.foot.rotation.set(-step * .13, 0, 0);
    }
  }

  let currentMood: PokerMood | null = null;
  avatar.setMood = mood => {
    if (mood === currentMood) return;
    currentMood = mood;
    const ctx = context;
    const gradient = ctx.createLinearGradient(0, 0, 0, 320);
    gradient.addColorStop(0, '#183340');
    gradient.addColorStop(.42, '#091d28');
    gradient.addColorStop(1, '#06131e');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 512, 320);
    ctx.strokeStyle = '#ddfff7';
    ctx.fillStyle = '#d1fff2';
    ctx.lineCap = 'round';
    ctx.lineWidth = 18;
    for (const x of [172, 340]) {
      if (mood === 'revealed') {
        ctx.beginPath(); ctx.moveTo(x - 30, 132); ctx.quadraticCurveTo(x, 92, x + 30, 132); ctx.stroke();
      } else {
        const eyeY = mood === 'thinking' && x === 172 ? 82 : 97;
        ctx.beginPath(); ctx.roundRect(x - 18, eyeY, 36, mood === 'ready' ? 67 : 59, 18); ctx.fill();
      }
    }
    ctx.lineWidth = 12;
    ctx.beginPath();
    if (mood === 'thinking') { ctx.moveTo(232, 224); ctx.lineTo(278, 224); }
    else { ctx.moveTo(219, 211); ctx.quadraticCurveTo(256, mood === 'revealed' ? 257 : 241, 293, 211); }
    ctx.stroke();
    ctx.fillStyle = '#91e9dd28';
    ctx.beginPath(); ctx.ellipse(107, 195, 22, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(405, 195, 22, 10, 0, 0, Math.PI * 2); ctx.fill();
    faceTexture.needsUpdate = true;
  };

  const originalMaterials = [shell, accent, joints, visor, upholstery, chairMetal].map(material => ({
    material, opacity: material.opacity, transparent: material.transparent, depthWrite: material.depthWrite,
  }));
  const bodyMaterials = new Set([shell, accent, joints, visor]);
  const clamp = (value: number) => Math.max(0, Math.min(1, value));
  const smooth = (value: number) => { const t = clamp(value); return t * t * (3 - 2 * t); };
  function fade(bodyOpacity: number, chairOpacity: number) {
    for (const original of originalMaterials) {
      const opacity = bodyMaterials.has(original.material) ? bodyOpacity : chairOpacity;
      const transparent = opacity < 1 || original.transparent;
      if (original.material.transparent !== transparent) {
        original.material.transparent = transparent;
        original.material.needsUpdate = true;
      }
      original.material.opacity = original.opacity * opacity;
      original.material.depthWrite = opacity < 1 ? false : original.depthWrite;
    }
  }

  avatar.resetPose = () => {
    body.visible = chair.visible = true;
    body.position.set(0, seatedLift, 0);
    body.rotation.set(0, 0, 0);
    body.scale.set(1, 1, 1);
    chair.position.set(0, 0, 0);
    chair.rotation.set(0, 0, 0);
    chair.scale.set(1, 1, 1);
    pose(0, 0, 0);
    fade(1, 1);
    avatar.setMood('thinking');
  };
  avatar.setColor = nextColor => { accent.color.setHex(nextColor); };
  avatar.setDeparture = progress => {
    const t = Number.isFinite(progress) ? clamp(progress) : 0;
    if (t === 0) { avatar.resetPose(); return; }
    const stand = smooth(t / .2);
    const turn = smooth((t - .1) / .24);
    const walk = clamp((t - .3) / .7);
    const stride = walk * Math.PI * 6;
    const strength = smooth(walk / .12);
    body.position.set(0, seatedLift + .14 * stand + Math.abs(Math.sin(stride)) * .018 * strength, -2.4 * smooth(walk));
    body.rotation.set(0, Math.PI * turn, 0);
    pose(stand, stride, strength);
    fade(1 - smooth((t - .8) / .2), 1 - smooth((t - .86) / .14));
  };
  avatar.resetPose();
  return avatar;
}

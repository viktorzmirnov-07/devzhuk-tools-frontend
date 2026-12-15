import {
  Bone, Color, DoubleSide, Group, MathUtils, Matrix4, Mesh, MeshStandardMaterial, NoBlending, NormalBlending, Object3D, Quaternion, SkinnedMesh, Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { fitAccessory, makeCocktail, makeFaceDetails, releaseCocktailGeometry, tumbler } from './pokerPreviewAccessories';
import { prepareRig } from './pokerAvatarGeometry';
import { makeEyes } from './pokerEyes';
import { bomberShell, clearGarmentPatterns, makeGarmentDetails } from './pokerGarments';
import { deskHeight, drinkPlace } from '../environment/pokerFurniture';
import { usesImportedHair } from './pokerHairstyles';
import { makeDealerCards, makeDealerHair, makeDealerSleeves, makeDealerUniform } from './pokerDealerClothing';
import { defaultPreviewAppearance, previewAppearanceOptions, type PreviewAppearance } from '../../model/pokerPreviewAppearance';
import { sampleSipMotion } from './pokerPreviewSip';
import type { DeparturePose } from './pokerDeparture';
import { applyWardrobeFabric, loadWardrobeFabric, mapWardrobeFabric, releaseWardrobeFabric } from '../materials/pokerWardrobeFabric';

export { defaultPreviewAppearance, guestPreviewAppearance, previewAppearanceOptions, type PreviewAppearance } from '../../model/pokerPreviewAppearance';
type Guest = 'regular' | 'guest';
let sourceModels: Record<Guest, Group> | undefined;
let loading: Promise<void> | undefined;
let instances = 0;
let drinkContents: MeshStandardMaterial | undefined;

const releaseSource = (model: Group) => {
  model.traverse(part => {
    if (!(part instanceof Mesh)) return;
    part.geometry.dispose();
    for (const mat of Array.isArray(part.material) ? part.material : [part.material]) mat.dispose();
    if (part instanceof SkinnedMesh) part.skeleton.dispose();
  });
};

/** Load both bundled Quaternius rigs once before instantiating seats. */
export const loadPreviewAvatarModels = () => {
  if (sourceModels) return Promise.resolve();
  if (!loading) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const fetchModel = async (role: Guest) =>
      (await loader.loadAsync(import.meta.env.BASE_URL + 'poker-preview/models/lounge-' + role + '.glb?v=wardrobe-2')).scene;
    loading = Promise.allSettled([fetchModel('regular'), fetchModel('guest'), loadWardrobeFabric()]).then(([regular, guest, fabric]) => {
      if (regular.status === 'fulfilled' && guest.status === 'fulfilled' && fabric.status === 'fulfilled') {
        prepareRig(regular.value, false);
        prepareRig(guest.value, true);
        sourceModels = { regular: regular.value, guest: guest.value };
      } else {
        if (regular.status === 'fulfilled') releaseSource(regular.value);
        if (guest.status === 'fulfilled') releaseSource(guest.value);
        releaseWardrobeFabric();
        throw new Error('The lounge characters could not be loaded.');
      }
    }).finally(() => { loading = undefined; });
  }
  return loading;
};

export const releasePreviewAvatarModels = () => {
  if (instances || !sourceModels) return;
  releaseSource(sourceModels.regular);
  releaseSource(sourceModels.guest);
  clearGarmentPatterns();
  releaseCocktailGeometry();
  drinkContents?.dispose();
  drinkContents = undefined;
  releaseWardrobeFabric();
  sourceModels = undefined;
};

/** Floor-relative and facing +Z. Both endpoints of the sip return to the coaster. */
export const createPreviewAvatar = (
  initial: PreviewAppearance = defaultPreviewAppearance, variant: Guest = 'regular',
  role: 'player' | 'dealer' = 'player',
) => {
  if (!sourceModels) throw new Error('Load the lounge characters before creating a seat.');
  const root = new Group();
  const seat = new Group();
  seat.add(root);
  // Shoe tread in each posed rig's modeling coordinates. One scene unit is one metre.
  const sole = variant === 'regular' ? .411 : .326;
  root.position.y = -sole;
  const character = cloneRig(sourceModels[variant]) as Group;
  root.add(character);
  root.updateMatrixWorld(true);
  instances++;
  const materials = new Map<string, MeshStandardMaterial>();
  const importedMeshes: SkinnedMesh[] = [];
  const skeletons: SkinnedMesh['skeleton'][] = [];
  character.traverse(part => {
    if (!(part instanceof SkinnedMesh)) return;
    // SkeletonUtils clones one palette per mesh. Parts with exactly the same
    // joints and rest transforms can upload one bone texture for this person.
    const binding = part.skeleton;
    const shared = skeletons.find(other => other.bones.length === binding.bones.length &&
      other.bones.every((bone, i) => bone === binding.bones[i] && other.boneInverses[i].equals(binding.boneInverses[i])));
    if (shared) part.skeleton = shared;
    else skeletons.push(binding);
    const original = part.material as MeshStandardMaterial;
    const materialName = part.parent?.name === 'Casual_Feet' && original.name === 'Purple' ? 'Sneaker trim' : original.name;
    const cloth = /Body|Legs/.test(part.name + ' ' + part.parent?.name) && original.name !== 'Skin';
    if (cloth && role === 'player') mapWardrobeFabric(part);
    if (!materials.has(materialName)) {
      const material = original.clone();
      material.metalness = 0;
      material.roughness = .83;
      if (role === 'player' && cloth && /Orange|LightBlue/.test(materialName)) applyWardrobeFabric(material, 'hoodie');
      materials.set(materialName, material);
    }
    part.material = materials.get(materialName)!;
    part.castShadow = part.receiveShadow = true;
    part.frustumCulled = true;
    importedMeshes.push(part);
  });
  character.position.y = -.055;
  const body = character.getObjectByName('Casual_Body')!;
  const pullover = variant === 'guest' ? body.children.find(p => p instanceof SkinnedMesh && p.material.name === 'Purple') as SkinnedMesh | undefined : undefined;
  const pulloverGeometry = pullover?.geometry;
  const tailored = character.getObjectByName('Tailored_Body')!;
  const lightShirt = character.getObjectByName(variant === 'regular' ? 'Silk_Body' : 'Jersey_Body')!;
  const bone = (name: string) => {
    const result = character.getObjectByName(name);
    if (!(result instanceof Bone)) throw new Error('Missing character joint ' + name);
    return result;
  };
  const sculptMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: .73 });
  const glassMaterial = new MeshStandardMaterial({
    color: '#d1efeb', transparent: true, opacity: .17, roughness: .2, metalness: .12, depthWrite: false, side: DoubleSide,
  });
  // The cup wall is a convex, open cylinder. Both sides have the same tint.
  glassMaterial.forceSinglePass = true;
  // The drink stays on the coaster when its owner fades at the door.
  drinkContents ??= sculptMaterial.clone();
  const cocktail = makeCocktail(drinkContents, glassMaterial);
  cocktail.name = 'Cocktail';
  root.add(cocktail);

  const head = bone('Head');
  root.updateMatrixWorld(true);
  // Imported centimeters and bone axes differ from our modeling space. Anchor
  // glasses and hat to the original head in upright meters.
  const uprightSocket = (joint: Bone) => {
    const socket = new Group();
    const scale = joint.getWorldScale(new Vector3());
    socket.scale.set(1 / scale.x, 1 / scale.y, 1 / scale.z);
    socket.quaternion.copy(joint.getWorldQuaternion(new Quaternion())).invert();
    joint.add(socket);
    return socket;
  };
  const chest = bone('Chest');
  const shirt = uprightSocket(chest);
  const face = uprightSocket(head);
  const neutralHead = head.quaternion.clone().normalize();
  const neutralChest = chest.quaternion.clone().normalize();
  const shoulderRoots = ['L', 'R'].map(side => {
    const joint = bone('Shoulder' + side);
    return { joint, position: joint.position.clone(), rotation: joint.quaternion.clone() };
  });
  const counterBreath = new Quaternion();
  // Use anatomical axes even when the two source skeletons use different bone axes.
  const headUp = new Vector3(0, 1, 0).applyQuaternion(face.quaternion);
  const headRight = new Vector3(1, 0, 0).applyQuaternion(face.quaternion);
  const headForward = new Vector3(0, 0, 1).applyQuaternion(face.quaternion);
  const chestRight = new Vector3(1, 0, 0).applyQuaternion(shirt.quaternion);
  const chestUp = new Vector3(0, 1, 0).applyQuaternion(shirt.quaternion);
  const chestForward = new Vector3(0, 0, 1).applyQuaternion(shirt.quaternion);
  let idleYaw = 0, idlePitch = 0, idleRoll = 0;
  let gazeX = 0, gazeY = 0, blink = 0;
  let eyes: ReturnType<typeof makeEyes> | undefined;
  const motion = { lift: 0, reach: 0, tilt: 0 };
  const direction = new Vector3(), aimLocal = new Vector3();
  const rootRotation = new Quaternion(), parentRotation = new Quaternion(), swing = new Quaternion();
  // The seat does not move during a pose. Share the inverse transform across
  // all IK chains instead of recomputing it for each joint and fingertip.
  const inverseRoot = new Matrix4(), inverseRotation = new Quaternion();
  const beginPose = () => {
    root.getWorldQuaternion(rootRotation);
    inverseRotation.copy(rootRotation).invert();
    inverseRoot.copy(root.matrixWorld).invert();
  };
  beginPose();
  const localPosition = (obj: Object3D, out: Vector3) => obj.getWorldPosition(out).applyMatrix4(inverseRoot);

  // Each segment starts from the source rig's bind rotation, so repeatedly
  // sampling the same progress or reversing a sip cannot accumulate joint drift.
  const limb = (joint: Bone, tip: Bone) => {
    const neutral = joint.quaternion.clone();
    const restDirection = tip.position.clone().applyQuaternion(neutral).normalize();
    return {
      joint, tip,
      aim(targetDirection: Vector3) {
        joint.parent!.getWorldQuaternion(parentRotation).invert();
        aimLocal.copy(targetDirection).applyQuaternion(rootRotation).applyQuaternion(parentRotation).normalize();
        swing.setFromUnitVectors(restDirection, aimLocal);
        joint.quaternion.copy(swing).multiply(neutral);
      },
    };
  };

  const makeArm = (side: 'R' | 'L') => {
    const shoulder = bone('UpperArm' + side), elbow = bone('LowerArm' + side), wrist = bone('Hand' + side);
    // The hoodie rig has a substantially longer palm than the tee rig.
    // Fit both to an adult hand before measuring the finger axes for the grip.
    wrist.scale.multiplyScalar(variant === 'regular' ? .84 : .70);
    const firstKnuckle = variant === 'regular' ? 1 : 2;
    const middle = bone('Middle' + firstKnuckle + side);
    const index = bone('Index' + firstKnuckle + side), pinky = bone('Pinky' + firstKnuckle + side);
    const shoulderAt = new Vector3(), wristAt = new Vector3(), elbowAt = new Vector3();
    localPosition(shoulder, shoulderAt);
    const upperLength = shoulderAt.distanceTo(localPosition(elbow, elbowAt));
    const lowerLength = elbowAt.distanceTo(localPosition(wrist, wristAt));
    const upper = limb(shoulder, elbow), lower = limb(elbow, wrist), palm = limb(wrist, middle);
    const axis = new Vector3(), pole = new Vector3();
    const outward = side === 'R' ? -1 : 1;
    // Drop the elbows beside the ribs. The drinking elbow has to stay outside
    // the chest even as the upturned palm crosses the centre of the body.
    const elbowDirection = role === 'dealer' ? new Vector3(outward * .44, -1, -.24) : new Vector3(outward * .34, -1, -.38);
    const drinkingElbow = new Vector3(outward * 1.15, -1, -.15);
    const handRotation = new Quaternion(), palmNormal = new Vector3(), targetNormal = new Vector3(), twist = new Vector3();
    const fingerAxis = middle.position.clone().normalize();
    const span = index.position.clone().sub(pinky.position);
    const palmAxis = new Vector3().crossVectors(fingerAxis, span)
      .multiplyScalar(-outward).normalize();
    const neutralWristInverse = wrist.quaternion.clone().invert();
    const forearmAxis = wrist.position.clone().normalize(), handDelta = new Quaternion(), roll = new Quaternion();
    // Curl the source finger bones around the glass, or let them rest loosely
    // on the felt. The axes are measured in the individual hand's rest frame.
    const curlAxis = new Vector3().crossVectors(palmAxis, fingerAxis)
      .applyQuaternion(wrist.getWorldQuaternion(new Quaternion())).normalize();
    const tumblerCurl = { Index: [.16, .43, .42], Middle: [.28, .50, .42], Ring: [.19, .47, .39], Pinky: [.23, .29, .26] };
    const knuckles: { joint: Bone; neutral: Quaternion; axis: Vector3; segment: number; rest: number }[] = [];
    for (const digit of ['Index', 'Middle', 'Ring', 'Pinky'] as const) {
      const joints = [firstKnuckle, firstKnuckle + 1, firstKnuckle + 2].map(n => bone(digit + n + side));
      const axes = joints.map(j => curlAxis.clone().applyQuaternion(j.getWorldQuaternion(new Quaternion()).invert()));
      const curl = role === 'dealer' ? (side === 'L' ? [.26, .55, .32] : [digit === 'Index' ? .07 : .02, .09, .10])
        : side === 'R' ? tumblerCurl[digit] : [.03, .12, .09];
      joints.forEach((joint, i) => {
        knuckles.push({ joint, neutral: joint.quaternion.clone(), axis: axes[i], segment: i, rest: curl[i] });
        joint.rotateOnAxis(axes[i], curl[i]);
      });
    }
    let lastCurl: readonly number[] | undefined, lastAmount = 0;
    const poseFingers = (curl: readonly number[], amount = 1) => {
      if (curl === lastCurl && amount === lastAmount) return;
      lastCurl = curl;
      lastAmount = amount;
      for (const { joint, neutral, axis, segment, rest } of knuckles) {
        joint.quaternion.copy(neutral);
        joint.rotateOnAxis(axis, MathUtils.lerp(rest, curl[segment], amount));
      }
    };
    const aim = (targetWrist: Vector3, targetFingers: Vector3, holdingGlass = false, handBack?: Vector3) => {
      localPosition(shoulder, shoulderAt);
      axis.subVectors(targetWrist, shoulderAt);
      const distance = MathUtils.clamp(axis.length(), Math.abs(upperLength - lowerLength) + .001, upperLength + lowerLength - .001);
      axis.normalize();
      pole.copy(elbowDirection);
      if (holdingGlass) pole.lerp(drinkingElbow, motion.lift);
      pole.addScaledVector(axis, -pole.dot(axis)).normalize();
      const along = (upperLength ** 2 - lowerLength ** 2 + distance ** 2) / (2 * distance);
      const depth = Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2));
      elbowAt.copy(shoulderAt).addScaledVector(axis, along).addScaledVector(pole, depth);
      wristAt.copy(shoulderAt).addScaledVector(axis, distance);
      upper.aim(direction.subVectors(elbowAt, shoulderAt));
      lower.aim(direction.subVectors(wristAt, elbowAt));
      palm.aim(direction.subVectors(targetFingers, wristAt));
      // The knuckles share the same wrist frame. Rotate their two measured
      // axes once, avoiding four more world-space traversals per hand.
      wrist.getWorldQuaternion(handRotation).premultiply(inverseRotation);
      axis.copy(fingerAxis).applyQuaternion(handRotation);
      palmNormal.copy(palmAxis).applyQuaternion(handRotation);
      if (handBack) targetNormal.copy(handBack);
      else if (role === 'dealer') targetNormal.set(side === 'R' ? -.04 : .08, side === 'R' ? 1 : -1, .07);
      else targetNormal.set(side === 'R' ? -1 : 0, side === 'R' ? .04 : 1, 0);
      if (holdingGlass) targetNormal.applyQuaternion(cocktail.quaternion);
      targetNormal.addScaledVector(axis, -targetNormal.dot(axis)).normalize();
      const angle = Math.atan2(axis.dot(twist.crossVectors(palmNormal, targetNormal)), palmNormal.dot(targetNormal));
      wrist.rotateOnAxis(fingerAxis, angle);
      // Pronation rolls the forearm. Applying the whole twist at the wrist
      // collapses the sleeve into a point on the rig's blended skin weights.
      handDelta.copy(wrist.quaternion).multiply(neutralWristInverse);
      const axial = handDelta.x * forearmAxis.x + handDelta.y * forearmAxis.y + handDelta.z * forearmAxis.z;
      const twistAngle = 2 * Math.atan2(axial * (handDelta.w < 0 ? -1 : 1), Math.abs(handDelta.w));
      roll.setFromAxisAngle(forearmAxis, twistAngle * .83);
      elbow.quaternion.multiply(roll);
      wrist.quaternion.premultiply(roll.invert());
    };
    return { aim, poseFingers };
  };
  const rightArm = makeArm('R'), leftArm = makeArm('L');
  const firstKnuckle = variant === 'regular' ? 1 : 2;
  const makeThumb = (side: 'L' | 'R') => {
    const base = bone('Thumb' + firstKnuckle + side), next = bone('Thumb' + (firstKnuckle + 1) + side);
    return { base, next, lower: limb(base, next), upper: variant === 'regular' ? limb(next, bone('Thumb3' + side)) : null };
  };
  const rightThumb = makeThumb('R'), leftThumb = makeThumb('L');
  const seatedSlope = variant === 'regular' ? .052 : .15;
  const stepLength = .50;
  const legs = (['R', 'L'] as const).map(side => {
    const sign = side === 'R' ? -1 : 1;
    const upper = bone('UpperLeg' + side), knee = bone('LowerLeg' + side), ankle = bone('Foot' + side);
    root.updateMatrixWorld(true);
    const neutralFoot = ankle.getWorldQuaternion(new Quaternion());
    const thigh = limb(upper, knee), shin = limb(knee, ankle);
    const parent = new Quaternion();
    // Measure each rig in metres. The feet come in under the hips for walking.
    const hipAt = localPosition(upper, new Vector3()), kneeAt = localPosition(knee, new Vector3());
    const lateral = (sign * .085 - hipAt.x) / 2;
    const upperSpan = Math.sqrt(hipAt.distanceToSquared(kneeAt) - lateral ** 2);
    const lowerSpan = Math.sqrt(kneeAt.distanceToSquared(localPosition(ankle, direction)) - lateral ** 2);
    const seatedThigh = new Vector3(sign * .09, -seatedSlope, .99);
    const seatedShin = new Vector3(sign * .05, -.99, -.28);
    return (stand: number, steps: number, departing = false) => {
      if (departing && stand > 0) {
        // The support foot stays at a fixed point along the route. Only the
        // other foot travels, first from rest and then two steps at a time.
        const offset = side === 'R' ? 1 : 0;
        const midSwing = 2 * Math.round((steps - offset) / 2) + offset;
        const start = Math.max(0, midSwing - .5);
        const t = MathUtils.clamp((steps - start) / (midSwing + .5 - start), 0, 1);
        const plant = MathUtils.lerp(Math.max(0, midSwing - 1), midSwing + 1, MathUtils.smoothstep(t, 0, 1));
        const forward = (plant - steps) * stepLength;
        const lift = .075 * Math.sin(Math.PI * t) ** 2;
        const down = .945 * (upperSpan + lowerSpan) + .026 * Math.cos(Math.PI * steps) ** 2 - lift;
        // Solve the knee in the sagittal plane, bending forward on the swing.
        const length = Math.hypot(down, forward);
        const bend = (upperSpan ** 2 + length ** 2 - lowerSpan ** 2) / (2 * upperSpan * length);
        const angle = Math.atan2(forward, down) + Math.acos(MathUtils.clamp(bend, -1, 1));
        const kneeY = -upperSpan * Math.cos(angle), kneeZ = upperSpan * Math.sin(angle);
        thigh.aim(direction.set(lateral, kneeY, kneeZ).normalize().lerp(seatedThigh, 1 - stand));
        shin.aim(direction.set(lateral, -down - kneeY, forward - kneeZ).normalize().lerp(seatedShin, 1 - stand));
      } else {
        thigh.aim(direction.set(sign * .09, -MathUtils.lerp(seatedSlope, 1, stand), .99 * (1 - stand)));
        shin.aim(direction.set(sign * .05, -.99, -.28 * (1 - stand) + .05 * stand));
      }
      const level = swing.copy(rootRotation).multiply(neutralFoot);
      ankle.parent!.getWorldQuaternion(parent);
      ankle.quaternion.copy(parent.invert()).multiply(level);
    };
  });
  for (const pose of legs) pose(0, 0);
  const feet = [bone('FootL'), bone('FootR')];
  const lowerAnkle = () => {
    return Math.min(localPosition(feet[0], direction).y, localPosition(feet[1], direction).y);
  };
  const seatedAnkle = lowerAnkle();
  // One forearm lies diagonally across the table while the drinking hand
  // reaches for its tumbler. The upper spine leans slightly into the exchange.
  const abdomen = bone('Abdomen');
  abdomen.rotateX(role === 'dealer' ? .18 : .12);
  const seatedSpine = abdomen.quaternion.clone();
  const table = sole + deskHeight;
  const handRest = table - (variant === 'guest' ? .012 : .004);
  const leftWrist = new Vector3(.178, handRest + (variant === 'guest' ? .064 : .049), .30);
  const leftKnuckles = new Vector3(.11, handRest + .033, .408);
  leftArm.aim(leftWrist, leftKnuckles);

  const wristTarget = new Vector3(), palmTarget = new Vector3();
  const restGlass = new Vector3(drinkPlace.x, table + drinkPlace.coasterHeight, drinkPlace.z);
  const gripWrist = new Vector3(-.065, .066, -.113), gripFingers = new Vector3(-.056, .071, -.008);
  const mouth = new Vector3(), rim = new Vector3();
  const thumbAt = new Vector3();

  const poseHead = (lift: number, tilt: number) => {
    const idle = 1 - lift;
    head.quaternion.copy(neutralHead);
    head.rotateOnAxis(headUp, idleYaw * idle);
    head.rotateOnAxis(headRight, idlePitch * idle + .06 * lift - .24 * tilt);
    head.rotateOnAxis(headForward, idleRoll * idle + .05 * lift);
    eyes?.pose(Math.max(blink, .86 * MathUtils.smoothstep(tilt, .52, .94)),
      gazeX * idle - 3 * lift * idle, gazeY * idle - 3.2 * lift);
  };

  const setIdle = (milliseconds: number | null, seatId: number) => {
    chest.quaternion.copy(neutralChest);
    if (milliseconds === null) {
      idleYaw = idlePitch = idleRoll = 0;
      blink = gazeX = gazeY = 0;
    } else {
      const time = milliseconds / 1000;
      const phase = (seatId * 2.39996323) % (2 * Math.PI);
      const breath = Math.sin(time * (1.32 + .13 * Math.sin(phase)) + phase + .18 * Math.sin(.55 * time + phase));
      // The eyes find a player or the cards first. The head follows, then the
      // shoulders settle. Absolute time keeps the pose stable after a hidden tab.
      const period = 5.2 + .75 * Math.cos(phase);
      const local = time + phase * 3;
      const cycle = Math.floor(local / period);
      const beat = local % period;
      const hold = 1.94 + .60 * Math.sin(cycle * 1.7 + phase);
      const cards = cycle % 3 === 1;
      const turn = cards ? .15 : Math.sin(cycle * 2.4 + phase);
      const look = MathUtils.smoothstep(beat, .06, .25) * (1 - MathUtils.smoothstep(beat, hold, hold + .22));
      const follow = MathUtils.smoothstep(beat, .20, .79) * (1 - MathUtils.smoothstep(beat, hold + .12, hold + .95));
      const settle = MathUtils.smoothstep(beat, .36, 1.03) * (1 - MathUtils.smoothstep(beat, hold + .28, hold + 1.21));
      gazeX = turn * (5.8 * look - 2.6 * follow);
      gazeY = cards ? -4.1 * look + 1.6 * follow : .7 * look;
      idleYaw = .26 * turn * follow + .015 * Math.sin(time * .64 + phase);
      idlePitch = (cards ? .225 : -.055) * follow - .009 * breath;
      idleRoll = .023 * Math.sin(time * .47 + phase) - .035 * turn * settle;
      chest.rotateOnAxis(chestRight, .021 * breath + (cards ? .038 : -.012) * settle);
      chest.rotateOnAxis(chestUp, .05 * turn * settle);
      // Vary the pause between blinks and leave a longer reopening phase.
      const clock = time + phase * 1.57 + .45 * Math.sin(.89 * time + phase);
      const blinkTime = clock % (3.62 + .53 * Math.sin(phase));
      blink = MathUtils.smoothstep(blinkTime, 0, .096) * (1 - MathUtils.smoothstep(blinkTime, .135, .30));
    }
    // Keep the forearms supported on the felt while the chest breathes.
    // Counter at the clavicles so idle seats need no per-frame arm IK.
    counterBreath.copy(chest.quaternion).invert().multiply(neutralChest);
    for (const { joint, position, rotation } of shoulderRoots) {
      joint.position.copy(position).applyQuaternion(counterBreath);
      joint.quaternion.copy(counterBreath).multiply(rotation);
    }
    poseHead(motion.lift, motion.tilt);
  };

  const setSipProgress = (t: number) => {
    beginPose();
    sampleSipMotion(MathUtils.clamp(t, 0, 1), motion);
    const { lift, reach, tilt } = motion;
    // Bring the rim to this actor's mouth even when the imported faces have
    // different chin heights. The wrist and glass use the same motion sample.
    poseHead(lift, tilt);
    face.localToWorld(mouth.set(0, .031, .116)).applyMatrix4(inverseRoot);
    cocktail.rotation.x = -.89 * tilt;
    cocktail.rotation.y = .55 * lift;
    cocktail.rotation.z = -.07 * tilt;
    rim.set(0, tumbler.height, -tumbler.radius).applyQuaternion(cocktail.quaternion);
    cocktail.position.lerpVectors(restGlass, mouth.sub(rim), lift);
    // Leave space between the wrist and the chest on the way up and down.
    cocktail.position.z += .070 * reach * (1 - lift);
    cocktail.position.x -= .032 * Math.sin(Math.PI * lift);
    wristTarget.copy(gripWrist).applyQuaternion(cocktail.quaternion).add(cocktail.position);
    palmTarget.copy(gripFingers).applyQuaternion(cocktail.quaternion).add(cocktail.position);
    rightArm.aim(wristTarget, palmTarget, true);
    // Oppose the curled fingers at the near wall of the glass.
    const thumbContact = direction.set(.020, .081, variant === 'regular' ? -.050 : -.039).applyQuaternion(cocktail.quaternion).add(cocktail.position);
    rightThumb.lower.aim(thumbContact.sub(localPosition(rightThumb.base, thumbAt)));
    if (rightThumb.upper) {
      thumbContact.set(.030, .080, -.048).applyQuaternion(cocktail.quaternion).add(cocktail.position);
      rightThumb.upper.aim(thumbContact.sub(localPosition(rightThumb.next, thumbAt)));
    }
  };

  // The glass stays at the rail as the player leaves the chair. Pose the
  // skeleton in station coordinates, then turn and translate the character.
  const handBack = new Vector3();
  const looseGrip = [.15, .22, .13];
  const visibleMaterials = [...materials.values(), sculptMaterial];
  // Explicit NoBlending keeps the same alpha-capable shader for solid and
  // fading players. Only the draw order, blend and depth state have to change.
  for (const mat of visibleMaterials) mat.blending = NoBlending;
  let opacity = 1;
  const setDeparture = (progress: number, path?: DeparturePose) => {
    const stand = MathUtils.smoothstep(progress, 0, .25);
    const steps = (path?.distance ?? 0) / stepLength;
    const stride = Math.sin(steps * Math.PI);
    character.position.set(0, -.055, 0);
    character.rotation.y = 0;
    abdomen.quaternion.copy(seatedSpine);
    abdomen.rotateX(.13 * Math.sin(Math.PI * stand) - .095 * stand);
    // Solve the seated grip only if a sip was interrupted or the player
    // rejoins. A walking hand no longer reaches for the glass every frame.
    setIdle(null, 0);
    if (!stand || motion.lift > 0) setSipProgress(0);
    else beginPose();
    for (const pose of legs) pose(stand, steps, true);
    rightArm.poseFingers(looseGrip, MathUtils.smoothstep(stand, 0, .55));
    leftArm.poseFingers(looseGrip, stand);
    const turn = path?.turn ?? 0;
    chest.rotateOnAxis(chestUp, .055 * stride + .11 * turn);
    chest.rotateOnAxis(chestForward, -.025 * stride);
    head.rotateOnAxis(headUp, -.045 * stride + .41 * turn);
    head.rotateOnAxis(headRight, -.10 * Math.sin(Math.PI * stand));
    if (turn) eyes?.pose(0, 4 * turn, 0);
    if (stand > 0) {
      // Swing opposite the advancing leg. Raise the wrist a little at both
      // ends of the arc so the elbows stay loose.
      const height = (variant === 'regular' ? .945 : .997) + .031 * stride ** 2;
      rightArm.aim(wristTarget.copy(gripWrist).add(restGlass).lerp(direction.set(-.22, height, .12 + stride * .16), stand),
        palmTarget.copy(gripFingers).add(restGlass).lerp(direction.set(-.21, height - .10, .145 + stride * .19), stand));
      leftArm.aim(wristTarget.copy(leftWrist).lerp(direction.set(.22, height, .12 - stride * .16), stand),
        palmTarget.copy(leftKnuckles).lerp(direction.set(.21, height - .10, .145 - stride * .19), stand),
        false, handBack.set(stand, 1 - stand, 0));
    } else {
      leftArm.aim(leftWrist, leftKnuckles);
    }
    character.rotation.y = path?.yaw ?? 0;
    // Keep one shoe planted through the stand and stride on the live room's measured floor.
    character.position.y += seatedAnkle - lowerAnkle() + (variant === 'guest' ? .003 * stand : 0);
    character.position.x = path?.x ?? 0;
    character.position.z = path?.z ?? 0;
    const nextOpacity = path?.fade ?? 1;
    if (opacity === nextOpacity) return;
    opacity = nextOpacity;
    for (const mat of visibleMaterials) {
      if (mat.transparent !== (opacity < 1)) {
        mat.transparent = opacity < 1;
        mat.blending = opacity < 1 ? NormalBlending : NoBlending;
        mat.depthWrite = opacity === 1;
      }
      mat.opacity = opacity;
    }
  };

  let details: ReturnType<typeof fitAccessory> | undefined, shirtDetails: typeof details;
  let dealerHair: Mesh | undefined;
  let crownHeight = .27;
  const skinColor = new Color();
  const tint = (names: string[], color: Color | string) => {
    for (const name of names) materials.get(name)?.color.set(color);
  };
  let current: PreviewAppearance | undefined;
  const setAppearance = (next: PreviewAppearance) => {
    const skin = previewAppearanceOptions.skin.find(option => option.id === next.skin)!;
    const hair = role === 'dealer' ? '#44362f' : previewAppearanceOptions.hairColor.find(option => option.id === next.hairColor)!.color;
    const outfit = previewAppearanceOptions.outfit.find(option => option.id === next.outfit)!;
    tint(['Skin'], skin.color);
    tint(['Skin_Darker'], skinColor.set(skin.color).multiplyScalar(.78));
    if (variant === 'regular') {
      tint(['White'], role === 'dealer' ? '#262833' : outfit.color);
      tint(['Orange'], role === 'dealer' ? '#292a31' : '#49576a');
      tint(['Grey'], role === 'dealer' ? '#29272b' : '#a76348');
    } else {
      tint(['Purple'], outfit.color);
      tint(['LightBlue'], '#4a5968');
      tint(['White'], '#c3b89e');
      tint(['Sneaker trim'], '#70655b');
    }
    tint(['Hair', 'Hair_Blond', 'Hair_Brown', 'Eyebrows'], hair);
    for (const part of importedMeshes) {
      const material = part.material as MeshStandardMaterial;
      if (['Hair', 'Hair_Blond'].includes(material.name)) part.visible = role === 'player' && usesImportedHair(next);
    }
    if (!current || next.beard !== current.beard || next.glasses !== current.glasses || next.skin !== current.skin ||
        next.hairColor !== current.hairColor || next.hat !== current.hat || next.hair !== current.hair ||
        next.santaHat !== current.santaHat) {
      details?.dispose();
      const key = [variant, next.skin, hair, next.hair, next.santaHat ? 'santa' : next.hat, next.beard, next.glasses].join('/');
      details = fitAccessory(face, 'Face', key, sculptMaterial, () => makeFaceDetails(next, skin.color, hair, sculptMaterial));
      if (usesImportedHair(next)) crownHeight = variant === 'regular' ? .26 : .28;
      else {
        if (!details.geometry.boundingBox) details.geometry.computeBoundingBox();
        crownHeight = details.geometry.boundingBox!.max.y + (next.santaHat ? .035 : 0);
      }
    }
    if (!current || next.skin !== current.skin) {
      if (eyes) { eyes.mesh.removeFromParent(); eyes.mesh.geometry.dispose(); }
      eyes = makeEyes(variant, skin.color, sculptMaterial);
      face.add(eyes.mesh);
    }
    if (role === 'dealer' && next.skin !== current?.skin) {
      if (dealerHair) { dealerHair.removeFromParent(); dealerHair.geometry.dispose(); }
      dealerHair = makeDealerHair(skin.color, sculptMaterial);
      face.add(dealerHair);
    }
    if (!current || next.outfit !== current.outfit || next.garment !== current.garment) {
      shirtDetails?.dispose();
      const garment = next.garment ?? (variant === 'regular' ? 'tee' : 'hoodie');
      const cut = role === 'dealer' ? body
        : garment === 'cardigan' || garment === 'blazer' || garment === 'overshirt' || garment === 'turtleneck' ? tailored
        : garment === 'blouse' || garment === 'polo' || garment === 'henley' ? lightShirt : body;
      for (const piece of [body, tailored, lightShirt]) piece.visible = piece === cut;
      if (role === 'player') {
        applyWardrobeFabric(materials.get(variant === 'regular' ? 'White' : 'Purple'), garment);
        applyWardrobeFabric(materials.get('WardrobeCloth'), garment);
      }
      if (pullover && pulloverGeometry) {
        const bomber = garment === 'bomber';
        pullover.geometry = bomber ? bomberShell(pulloverGeometry, body.matrix) : pulloverGeometry;
        const fabric = pullover.material as MeshStandardMaterial;
        if (fabric.vertexColors !== bomber) { fabric.vertexColors = bomber; fabric.needsUpdate = true; }
      }
      tint(['WardrobeCloth'], outfit.color);
      tint(['WardrobeLining'], garment === 'turtleneck' ? outfit.color : garment === 'blazer' ? '#e5e0d8' : '#e8dbc3');
      tint(['WardrobeBelt'], '#835a43');
      const name = role === 'dealer' ? 'Dealer uniform' : 'Garment ' + garment;
      shirtDetails = fitAccessory(shirt, name, [name, next.outfit].join('/'), sculptMaterial, () =>
        role === 'dealer' ? makeDealerUniform(sculptMaterial) : makeGarmentDetails(garment, outfit.color, sculptMaterial, cut, shirt));
    }
    current = { ...next };
  };
  setAppearance(initial);
  let sleeves: Mesh | undefined;
  let dealerCards: Mesh | undefined;
  if (role === 'dealer') {
    cocktail.visible = false;
    // Support the deck in the left palm and slide a card out onto the felt.
    rightArm.aim(new Vector3(-.19, table + .037, .32), new Vector3(-.23, table + .020, .44));
    leftArm.aim(new Vector3(.17, table + .090, .18), new Vector3(.15, table + .077, .30));
    rightThumb.lower.aim(direction.set(.031, .002, .035));
    rightThumb.upper?.aim(direction.set(.024, -.003, .038));
    leftThumb.lower.aim(direction.set(.014, .016, .020));
    leftThumb.upper?.aim(direction.set(-.020, .006, .029));
    head.rotateOnAxis(headUp, -.065);
    head.rotateOnAxis(headRight, .055);
    const arms = ['R', 'L'].map(side => ['UpperArm', 'LowerArm', 'Hand'].map(joint =>
      localPosition(bone(joint + side), new Vector3())));
    sleeves = makeDealerSleeves(arms, sculptMaterial);
    const deckGrip = localPosition(bone('HandL'), new Vector3())
      .lerp(localPosition(bone('Middle1L'), new Vector3()), .72);
    const dealingTip = localPosition(bone('Index3R'), new Vector3());
    dealerCards = makeDealerCards(deckGrip, dealingTip, table, sculptMaterial);
    root.add(sleeves, dealerCards);
  } else setSipProgress(0);
  let disposed = false;
  return {
    root: seat, headSocket: face, setAppearance, setIdle, setSipProgress, setDeparture,
    poseStanding(crew?: 'camera' | 'sound') {
      beginPose();
      cocktail.visible = false;
      for (const pose of legs) pose(1, 0);
      for (const side of ['R', 'L'] as const) {
        const sign = side === 'R' ? -1 : 1;
        const shoulder = localPosition(bone('UpperArm' + side), new Vector3());
        const reach = new Vector3(sign * .06, -.48, .045);
        const grip = new Vector3(-sign * .012, -.12, .014);
        if (crew === 'sound') {
          reach.set(sign * .11, sign < 0 ? .39 : .24, .21);
          grip.set(-sign * .045, .065, .035);
        } else if (crew === 'camera') {
          reach.set(sign < 0 ? .045 : .07, sign < 0 ? -.24 : -.14, sign < 0 ? .24 : .32);
          grip.set(-sign * .035, -.012, .09);
        }
        const wrist = shoulder.clone().add(reach);
        const fingers = wrist.clone().add(grip);
        const arm = side === 'R' ? rightArm : leftArm;
        const handBack = new Vector3(sign, 0, .18);
        if (crew === 'sound') handBack.crossVectors(grip, direction.set(-1, .27, 0)).normalize();
        if (crew === 'camera' && side === 'L') handBack.set(.7, .6, 0);
        arm.aim(wrist, fingers, false, handBack);
        arm.poseFingers(crew ? [.72, .99, .68] : [.17, .23, .19]);
        const thumb = side === 'R' ? rightThumb : leftThumb;
        const target = localPosition(bone('Index' + (firstKnuckle + (crew ? 2 : 1)) + side), new Vector3());
        target.addScaledVector(handBack, crew ? -.018 : -.010);
        thumb.lower.aim(direction.subVectors(target, localPosition(thumb.base, thumbAt)));
        thumb.upper?.aim(direction.subVectors(target, localPosition(thumb.next, thumbAt)));
      }
    },
    setFirstPerson(value: boolean) {
      character.visible = !value;
    },
    placeAboveHead(out: Vector3) { return face.localToWorld(out.set(0, crownHeight + .105, 0)); },
    getEye() { return face.localToWorld(new Vector3(0, .107, .126)); },
    dispose() {
      if (disposed) return;
      disposed = true;
      seat.removeFromParent();
      for (const m of materials.values()) m.dispose();
      for (const skeleton of skeletons) skeleton.dispose();
      details?.dispose();
      eyes?.mesh.geometry.dispose();
      shirtDetails?.dispose();
      sleeves?.geometry.dispose();
      dealerCards?.geometry.dispose();
      dealerHair?.geometry.dispose();
      sculptMaterial.dispose();
      glassMaterial.dispose();
      instances--;
    },
  };
};

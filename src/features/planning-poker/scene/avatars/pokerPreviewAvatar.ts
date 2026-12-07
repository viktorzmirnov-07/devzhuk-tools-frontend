import {
  Bone, BufferAttribute, Color, DoubleSide, Group, MathUtils, Matrix4, Mesh, MeshStandardMaterial, Object3D, Quaternion, SkinnedMesh, Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneRig } from 'three/addons/utils/SkeletonUtils.js';
import { makeCocktail, makeEyes, makeFaceDetails, makeHeadwear, releaseCocktailGeometry, tumbler } from './pokerPreviewAccessories';
import { bomberShell, clearGarmentPatterns, makeGarmentDetails } from './pokerGarments';
import { deskHeight, drinkPlace } from '../environment/pokerFurniture';
import { usesImportedHair } from './pokerHairstyles';
import { makeDealerCards, makeDealerHair, makeDealerSleeves, makeDealerUniform } from './pokerDealerClothing';
import { defaultPreviewAppearance, previewAppearanceOptions, type PreviewAppearance } from '../../model/pokerPreviewAppearance';
import { sampleSipMotion } from './pokerPreviewSip';
import { applyWardrobeFabric, loadWardrobeFabric, mapWardrobeFabric, releaseWardrobeFabric } from '../materials/pokerWardrobeFabric';

export { defaultPreviewAppearance, guestPreviewAppearance, previewAppearanceOptions, type PreviewAppearance } from '../../model/pokerPreviewAppearance';
type Guest = 'regular' | 'guest';
let sourceModels: Record<Guest, Group> | undefined;
let loading: Promise<void> | undefined;
let instances = 0;

const releaseSource = (model: Group) => {
  model.traverse(part => {
    if (!(part instanceof Mesh)) return;
    part.geometry.dispose();
    for (const mat of Array.isArray(part.material) ? part.material : [part.material]) mat.dispose();
    if (part instanceof SkinnedMesh) part.skeleton.dispose();
  });
};

// The hoodie rig weights alternating vertices at the heel of each palm to
// either the hand or the forearm. A bent wrist pulls those triangles into
// spikes. Blend that seam once in bind space for all instances and outfits.
const blendGuestWrists = (model: Group) => {
  const fitted = new Set<SkinnedMesh['geometry']>();
  model.traverse(part => {
    if (!(part instanceof SkinnedMesh) || (part.material as MeshStandardMaterial).name !== 'Skin' || fitted.has(part.geometry)) return;
    fitted.add(part.geometry);
    const { position, skinWeight, skinIndex } = part.geometry.attributes;
    const point = new Vector3();
    for (const side of ['L', 'R']) {
      const bones = part.skeleton.bones;
      const hand = bones.findIndex(b => b.name === 'Hand' + side), arm = bones.findIndex(b => b.name === 'LowerArm' + side);
      const middle = bones.find(b => b.name === 'Middle2' + side);
      if (hand < 0 || arm < 0 || !middle) continue;
      const palmLength = middle.position.length();
      const along = middle.position.clone().normalize();
      const toWrist = new Matrix4().multiplyMatrices(part.skeleton.boneInverses[hand], part.bindMatrix);
      for (let i = 0; i < position.count; i++) {
        let weight = 0;
        for (let j = 0; j < 4; j++) {
          const index = skinIndex.getComponent(i, j);
          if (index === arm || index === hand) weight += skinWeight.getComponent(i, j);
        }
        if (weight < .999) continue;
        const distance = point.fromBufferAttribute(position, i).applyMatrix4(toWrist).dot(along) / palmLength;
        const palm = MathUtils.smoothstep(distance, -.16, .28);
        skinIndex.setXYZW(i, hand, arm, 0, 0);
        skinWeight.setXYZW(i, palm, 1 - palm, 0, 0);
      }
    }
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
        blendGuestWrists(guest.value);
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
  releaseWardrobeFabric();
  sourceModels = undefined;
};

// The source style uses split vertices and face normals. Average coincident
// normals within each material to give skin and fabric a softly sculpted finish.
const styleCharacterMesh = (mesh: SkinnedMesh) => {
  const geometry = mesh.geometry;
  if (geometry.userData.loungeStyled) return;
  geometry.userData.loungeStyled = true;
  const positions = geometry.getAttribute('position');
  const point = new Vector3();
  if (mesh.name.includes('Body')) {
    const values = new Float32Array(positions.count * 3);
    const inverse = new Matrix4().copy(mesh.matrixWorld).invert();
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
      const torso = 1 - MathUtils.smoothstep(Math.abs(point.x), .165, .29);
      point.x *= 1 + .26 * torso;
      point.applyMatrix4(inverse).toArray(values, i * 3);
    }
    geometry.setAttribute('position', new BufferAttribute(values, 3));
  }
  geometry.deleteAttribute('normal');
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const size = geometry.boundingBox!.getSize(new Vector3()).length();
  const precision = 1e5 / Math.max(size, 1e-8);
  const source = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const pooled = new Map<string, Vector3>();
  const groups: Vector3[] = [];
  for (let i = 0; i < source.count; i++) {
    const key = Math.round(source.getX(i) * precision) + '/' + Math.round(source.getY(i) * precision) + '/' + Math.round(source.getZ(i) * precision);
    let normal = pooled.get(key);
    if (!normal) { normal = new Vector3(); pooled.set(key, normal); }
    normal.add(point.fromBufferAttribute(normals, i));
    groups.push(normal);
  }
  for (const normal of pooled.values()) normal.normalize();
  groups.forEach((n, i) => normals.setXYZ(i, n.x, n.y, n.z));
};

/** Floor-relative and facing +Z. Both endpoints of the sip return to the coaster. */
export const createPreviewAvatar = (initial: PreviewAppearance = defaultPreviewAppearance, variant: Guest = 'regular', role: 'player' | 'dealer' = 'player') => {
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
    styleCharacterMesh(part);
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
    // A posed hand can lie outside the imported bind-pose bounds.
    part.frustumCulled = false;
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
  const cocktail = makeCocktail(sculptMaterial, glassMaterial);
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
  let idleYaw = 0, idlePitch = 0, idleRoll = 0;
  let eyes: Mesh | undefined;
  const motion = { lift: 0, reach: 0, tilt: 0 };
  const direction = new Vector3(), aimLocal = new Vector3(), restDirection = new Vector3();
  const rootRotation = new Quaternion(), parentRotation = new Quaternion(), swing = new Quaternion();
  const localPosition = (obj: Object3D, out: Vector3) => {
    return root.worldToLocal(obj.getWorldPosition(out));
  };

  // Each segment starts from the source rig's bind rotation, so repeatedly
  // sampling the same progress or reversing a sip cannot accumulate joint drift.
  const limb = (joint: Bone, tip: Bone) => {
    const neutral = joint.quaternion.clone();
    const axis = tip.position.clone().normalize();
    return {
      joint, tip,
      aim(targetDirection: Vector3) {
        root.getWorldQuaternion(rootRotation);
        joint.parent!.getWorldQuaternion(parentRotation).invert();
        aimLocal.copy(targetDirection).applyQuaternion(rootRotation).applyQuaternion(parentRotation).normalize();
        restDirection.copy(axis).applyQuaternion(neutral).normalize();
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
    const elbowDirection = role === 'dealer' ? new Vector3(outward * .44, -1, -.24) : new Vector3(outward, -.55, -.40);
    const across = new Vector3(), palmNormal = new Vector3(), targetNormal = new Vector3(), twist = new Vector3();
    const fingerAxis = middle.position.clone().normalize();
    const span = index.position.clone().sub(pinky.position);
    const palmAxis = new Vector3().crossVectors(fingerAxis, span)
      .multiplyScalar(-outward).normalize();
    const neutralWristInverse = wrist.quaternion.clone().invert();
    const forearmAxis = wrist.position.clone().normalize(), handDelta = new Quaternion(), roll = new Quaternion();
    const palmDirection = new Vector3();
    // Curl the source finger bones around the glass, or let them rest loosely
    // on the felt. The axes are measured in the individual hand's rest frame.
    const curlAxis = new Vector3().crossVectors(palmAxis, fingerAxis)
      .applyQuaternion(wrist.getWorldQuaternion(new Quaternion())).normalize();
    const tumblerCurl = { Index: [.16, .43, .42], Middle: [.28, .50, .42], Ring: [.19, .47, .39], Pinky: [.23, .29, .26] };
    const knuckles: { joint: Bone; neutral: Quaternion; axis: Vector3; segment: number }[] = [];
    for (const digit of ['Index', 'Middle', 'Ring', 'Pinky'] as const) {
      const joints = [firstKnuckle, firstKnuckle + 1, firstKnuckle + 2].map(n => bone(digit + n + side));
      const axes = joints.map(j => curlAxis.clone().applyQuaternion(j.getWorldQuaternion(new Quaternion()).invert()));
      const curl = role === 'dealer' ? (side === 'L' ? [.26, .55, .32] : [digit === 'Index' ? .07 : .02, .09, .10])
        : side === 'R' ? tumblerCurl[digit] : [.03, .12, .09];
      joints.forEach((joint, i) => {
        knuckles.push({ joint, neutral: joint.quaternion.clone(), axis: axes[i], segment: i });
        joint.rotateOnAxis(axes[i], curl[i]);
      });
    }
    const poseFingers = (curl: readonly number[]) => {
      for (const { joint, neutral, axis, segment } of knuckles) {
        joint.quaternion.copy(neutral);
        joint.rotateOnAxis(axis, curl[segment]);
      }
    };
    const aim = (targetWrist: Vector3, targetFingers: Vector3, holdingGlass = false, handBack?: Vector3) => {
      localPosition(shoulder, shoulderAt);
      axis.subVectors(targetWrist, shoulderAt);
      const distance = MathUtils.clamp(axis.length(), Math.abs(upperLength - lowerLength) + .001, upperLength + lowerLength - .001);
      axis.normalize();
      pole.copy(elbowDirection);
      if (holdingGlass) {
        palmDirection.subVectors(targetWrist, targetFingers).normalize();
        pole.lerp(palmDirection, .86 * motion.lift);
      }
      pole.addScaledVector(axis, -pole.dot(axis)).normalize();
      const along = (upperLength ** 2 - lowerLength ** 2 + distance ** 2) / (2 * distance);
      const depth = Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2));
      elbowAt.copy(shoulderAt).addScaledVector(axis, along).addScaledVector(pole, depth);
      wristAt.copy(shoulderAt).addScaledVector(axis, distance);
      upper.aim(direction.subVectors(elbowAt, shoulderAt));
      lower.aim(direction.subVectors(wristAt, elbowAt));
      palm.aim(direction.subVectors(targetFingers, wristAt));
      localPosition(wrist, wristAt);
      axis.copy(localPosition(middle, across)).sub(wristAt).normalize();
      across.copy(localPosition(index, palmNormal)).sub(localPosition(pinky, targetNormal));
      palmNormal.crossVectors(axis, across).multiplyScalar(-outward).normalize();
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
  const legs = (['R', 'L'] as const).map(side => {
    const sign = side === 'R' ? -1 : 1;
    const upper = bone('UpperLeg' + side), knee = bone('LowerLeg' + side), ankle = bone('Foot' + side);
    root.updateMatrixWorld(true);
    const neutralFoot = ankle.getWorldQuaternion(new Quaternion());
    const thigh = limb(upper, knee), shin = limb(knee, ankle);
    const parent = new Quaternion();
    return (stand: number, step: number) => {
      thigh.aim(direction.set(sign * .09, -MathUtils.lerp(seatedSlope, 1, stand), .99 * (1 - stand) + sign * step * .35));
      shin.aim(direction.set(sign * .05, -.99, -.28 * (1 - stand) + .05 * stand - sign * step * .28));
      root.getWorldQuaternion(parent);
      const level = swing.copy(parent).multiply(neutralFoot);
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
  bone('Abdomen').rotateX(role === 'dealer' ? .18 : .12);
  const table = sole + deskHeight;
  const handRest = table - (variant === 'guest' ? .012 : .004);
  const leftWrist = new Vector3(.19, handRest + (variant === 'guest' ? .071 : .055), .26);
  const leftKnuckles = new Vector3(.12, handRest + .038, .37);
  leftArm.aim(leftWrist, leftKnuckles);

  const wristTarget = new Vector3(), palmTarget = new Vector3();
  const restGlass = new Vector3(drinkPlace.x, table + drinkPlace.coasterHeight, drinkPlace.z);
  const mouth = new Vector3(), rim = new Vector3();
  const thumbAt = new Vector3();

  const poseHead = (lift: number, tilt: number) => {
    const idle = 1 - lift;
    head.quaternion.copy(neutralHead);
    head.rotateOnAxis(headUp, idleYaw * idle);
    head.rotateOnAxis(headRight, idlePitch * idle + .085 * tilt);
    head.rotateOnAxis(headForward, idleRoll * idle + .05 * lift);
  };

  const setIdle = (milliseconds: number | null, seatId: number) => {
    chest.quaternion.copy(neutralChest);
    if (milliseconds === null) {
      idleYaw = idlePitch = idleRoll = 0;
      if (eyes) eyes.scale.y = 1;
    } else {
      const time = milliseconds / 1000;
      const phase = seatId * 2.39996323;
      const breath = Math.sin(time * (1.32 + .13 * Math.sin(phase)) + phase);
      chest.rotateOnAxis(chestRight, .018 * breath);
      // Look around the table, pause, then return to the cards. Each seat has
      // its own timing; using absolute time avoids catch-up work after a hidden tab.
      const glanceTime = time + phase * 2.1;
      const cycle = Math.floor(glanceTime / 7);
      const beat = glanceTime % 7;
      const glance = MathUtils.smoothstep(beat, .0, .75) * (1 - MathUtils.smoothstep(beat, 2.7, 3.7));
      const consultCards = cycle % 3 === 1;
      idleYaw = (consultCards ? .04 : .24 * Math.sin(cycle * 2.4 + phase)) * glance
        + .017 * Math.sin(time * .64 + phase);
      idlePitch = (consultCards ? .145 : -.033) * glance + .012 * breath;
      idleRoll = .028 * Math.sin(time * .47 + phase);
      const blinkPeriod = 3.65 + .56 * Math.sin(phase);
      const blinkTime = (time + phase * .72) % blinkPeriod;
      const closed = blinkTime < .24
        ? MathUtils.smoothstep(blinkTime, 0, .084) * (1 - MathUtils.smoothstep(blinkTime, .094, .24))
        : 0;
      if (eyes) eyes.scale.y = 1 - .95 * closed;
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
    sampleSipMotion(MathUtils.clamp(t, 0, 1), motion);
    const { lift, reach, tilt } = motion;
    // Bring the rim to this actor's mouth even when the imported faces have
    // different chin heights. The wrist and glass use the same motion sample.
    poseHead(lift, tilt);
    root.worldToLocal(face.localToWorld(mouth.set(0, .031, .116)));
    cocktail.rotation.x = -.84 * tilt;
    cocktail.rotation.z = -.07 * tilt;
    rim.set(0, tumbler.height, -tumbler.radius).applyQuaternion(cocktail.quaternion);
    cocktail.position.lerpVectors(restGlass, mouth.sub(rim), lift);
    cocktail.position.z += .016 * reach * (1 - lift);
    wristTarget.copy(cocktail.position).add(direction.set(-.065, .066, -.113).applyQuaternion(cocktail.quaternion));
    palmTarget.copy(cocktail.position).add(direction.set(-.056, .071, -.008).applyQuaternion(cocktail.quaternion));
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
  const setDeparture = (progress: number, grounded = false) => {
    const stand = MathUtils.smoothstep(progress, 0, .25);
    const walk = MathUtils.smoothstep(progress, .29, 1);
    const stride = Math.sin(walk * Math.PI * 5) * MathUtils.smoothstep(walk, 0, .09);
    character.position.set(0, -.055, 0);
    character.rotation.y = 0;
    setIdle(null, 0);
    for (const pose of legs) pose(stand, stride);
    setSipProgress(0);
    if (stand > 0) {
      rightArm.aim(wristTarget.lerp(direction.set(-.25, .79, -stride * .15), stand),
        palmTarget.lerp(direction.set(-.26, .68, -stride * .16), stand));
    }
    leftArm.aim(wristTarget.copy(leftWrist).lerp(direction.set(.25, .79, stride * .15), stand),
      palmTarget.copy(leftKnuckles).lerp(direction.set(.24, .68, stride * .16), stand));
    character.rotation.y = Math.PI * MathUtils.smoothstep(progress, .12, .42);
    // Keep one shoe planted through the stand and stride on the live room's measured floor.
    character.position.y += grounded ? seatedAnkle - lowerAnkle() : .035 * stand + .016 * Math.abs(stride);
    character.position.z = -.32 * stand - 1.75 * walk;
    const opacity = 1 - MathUtils.smoothstep(progress, .80, 1);
    for (const mat of [...materials.values(), sculptMaterial]) {
      if (mat.transparent !== (opacity < 1)) {
        mat.transparent = opacity < 1;
        mat.depthWrite = opacity === 1;
        mat.needsUpdate = true;
      }
      mat.opacity = opacity;
    }
  };

  let details: Mesh | undefined, shirtDetails: Mesh | undefined, hat: Mesh | null = null;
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
      if (['Eye', 'Brown', 'Eyebrows', 'Hair_Brown'].includes(material.name)) part.visible = false;
    }
    if (!current || next.beard !== current.beard || next.glasses !== current.glasses || next.skin !== current.skin || next.hairColor !== current.hairColor) {
      if (details) { details.removeFromParent(); details.geometry.dispose(); }
      details = makeFaceDetails(next, skin.color, hair, sculptMaterial);
      details.name = 'Face';
      face.add(details);
    }
    if (!current || next.skin !== current.skin) {
      if (eyes) { eyes.removeFromParent(); eyes.geometry.dispose(); }
      eyes = makeEyes(skin.color, sculptMaterial);
      face.add(eyes);
    }
    if (!current || next.hat !== current.hat || next.hair !== current.hair || next.skin !== current.skin || next.hairColor !== current.hairColor) {
      if (hat) { hat.removeFromParent(); hat.geometry.dispose(); }
      hat = role === 'dealer' ? makeDealerHair(skin.color, sculptMaterial) : makeHeadwear(next, skin.color, hair, sculptMaterial);
      if (hat) {
        hat.name = next.hat === 'none' ? 'Hairstyle' : next.hat;
        hat.geometry.computeBoundingBox();
        face.add(hat);
      }
      crownHeight = hat?.geometry.boundingBox?.max.y ?? (variant === 'regular' ? .26 : .28);
    }
    if (!current || next.outfit !== current.outfit || next.garment !== current.garment) {
      if (shirtDetails) { shirtDetails.removeFromParent(); shirtDetails.geometry.dispose(); }
      const garment = next.garment ?? (variant === 'regular' ? 'tee' : 'hoodie');
      const cut = role === 'dealer' ? body
        : garment === 'cardigan' || garment === 'blazer' || garment === 'overshirt' ? tailored
        : garment === 'blouse' || garment === 'polo' ? lightShirt : body;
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
      tint(['WardrobeLining'], garment === 'blazer' ? '#e5e0d8' : '#e8dbc3');
      tint(['WardrobeBelt'], '#835a43');
      shirtDetails = role === 'dealer' ? makeDealerUniform(sculptMaterial)
        : makeGarmentDetails(garment, outfit.color, sculptMaterial, cut, shirt);
      shirtDetails.name = role === 'dealer' ? 'Dealer uniform' : 'Garment ' + garment;
      shirt.add(shirtDetails);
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
    root: seat, setAppearance, setIdle, setSipProgress, setDeparture,
    poseStanding(crew?: 'camera' | 'sound') {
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
    setFirstPerson(value: boolean) { character.visible = !value; },
    placeAboveHead(out: Vector3) { return face.localToWorld(out.set(0, crownHeight + .105, 0)); },
    getEye() { return face.localToWorld(new Vector3(0, .107, .126)); },
    dispose() {
      if (disposed) return;
      disposed = true;
      seat.removeFromParent();
      for (const m of materials.values()) m.dispose();
      for (const skeleton of skeletons) skeleton.dispose();
      details?.geometry.dispose();
      eyes?.geometry.dispose();
      shirtDetails?.geometry.dispose();
      sleeves?.geometry.dispose();
      dealerCards?.geometry.dispose();
      hat?.geometry.dispose();
      sculptMaterial.dispose();
      glassMaterial.dispose();
      instances--;
    },
  };
};

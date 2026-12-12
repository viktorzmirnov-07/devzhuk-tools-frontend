import { BufferAttribute, Group, MathUtils, Matrix4, MeshStandardMaterial, SkinnedMesh, Sphere, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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

// The source style uses split vertices and face normals. Average coincident
// normals within each material to give skin and fabric a softly sculpted finish.
const styleCharacterMesh = (mesh: SkinnedMesh) => {
  const geometry = mesh.geometry;
  if (geometry.userData.loungeStyled) return;
  geometry.userData.loungeStyled = true;
  const positions = geometry.getAttribute('position');
  const point = new Vector3();
  const head = mesh.parent?.name === 'Casual_Head' && !Array.isArray(mesh.material) && mesh.material.name === 'Skin'
    ? mesh.skeleton.bones.find(joint => joint.name === 'Head')?.getWorldPosition(new Vector3()) : undefined;
  if (mesh.name.includes('Body') || head) {
    const values = new Float32Array(positions.count * 3);
    const inverse = new Matrix4().copy(mesh.matrixWorld).invert();
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld);
      if (head) {
        // Soften the squared-off nose in bind space. Leave the bridge and
        // cheek contours intact where the glasses and facial hair meet them.
        point.sub(head);
        const tip = (1 - MathUtils.smoothstep(Math.abs(point.x), .012, .023))
          * (1 - MathUtils.smoothstep(point.y, .057, .097)) * MathUtils.smoothstep(point.z, .114, .124);
        point.y += tip * .009;
        point.x *= 1 - tip * .18;
        point.z -= tip * (.003 + Math.abs(point.x) * .28);
        point.add(head);
      } else {
        const torso = 1 - MathUtils.smoothstep(Math.abs(point.x), .165, .29);
        point.x *= 1 + .26 * torso;
      }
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
  const { skinIndex, skinWeight } = geometry.attributes;
  const pooled = new Map<string, { normal: Vector3; first: number }>();
  const remap = new Uint32Array(source.count);
  const unique: number[] = [];
  const groups: Vector3[] = [];
  // Split corners can share one skinned vertex only if the two bind points
  // and all four joint influences agree. Keep the seam at moving joints.
  const sameVertex = (a: number, b: number) => {
    if (source.getX(a) !== source.getX(b) || source.getY(a) !== source.getY(b) || source.getZ(a) !== source.getZ(b)) return false;
    for (let n = 0; n < 4; n++)
      if (skinIndex.getComponent(a, n) !== skinIndex.getComponent(b, n) ||
          skinWeight.getComponent(a, n) !== skinWeight.getComponent(b, n)) return false;
    return true;
  };
  for (let i = 0; i < source.count; i++) {
    const key = Math.round(source.getX(i) * precision) + '/' + Math.round(source.getY(i) * precision) + '/' + Math.round(source.getZ(i) * precision);
    let group = pooled.get(key);
    if (!group) { group = { normal: new Vector3(), first: i }; pooled.set(key, group); }
    group.normal.add(point.fromBufferAttribute(normals, i));
    groups.push(group.normal);
    remap[i] = group.first !== i && sameVertex(group.first, i) ? remap[group.first] : unique.push(i) - 1;
  }
  for (const { normal } of pooled.values()) normal.normalize();
  groups.forEach((n, i) => normals.setXYZ(i, n.x, n.y, n.z));
  // The two shipped rigs have no UVs until wardrobe fitting.
  const attributes = Object.entries(geometry.attributes);
  if (!geometry.index || unique.length === source.count || attributes.length !== 4 ||
      attributes.some(([, a]) => !(a instanceof BufferAttribute))) return;
  for (const [name, a] of attributes) {
    const compact = new BufferAttribute(a.array.slice(0, unique.length * a.itemSize), a.itemSize, a.normalized);
    unique.forEach((index, i) => compact.copyAt(i, a as BufferAttribute, index));
    geometry.setAttribute(name, compact);
  }
  const index = geometry.index.clone();
  for (let i = 0; i < index.count; i++) index.setX(i, remap[index.getX(i)]);
  geometry.setIndex(index);
};

// The guest GLB exports three skeletons for the same joints. Their bind
// spaces differ by a constant offset. Move positions into a common space
// only after checking every joint, so one bone texture serves the whole rig.
const alignBindings = (part: SkinnedMesh, reference: SkinnedMesh) => {
  const from = part.skeleton, to = reference.skeleton;
  if (from === to || from.bones.length !== to.bones.length || !part.bindMatrix.equals(reference.bindMatrix)) return;
  const offset = to.boneInverses[0].clone().invert().multiply(from.boneInverses[0]);
  const test = new Matrix4();
  for (let i = 0; i < from.bones.length; i++) {
    if (from.bones[i] !== to.bones[i]) return;
    test.multiplyMatrices(to.boneInverses[i], offset);
    if (test.elements.some((value, j) => Math.abs(value - from.boneInverses[i].elements[j]) > 1e-8)) return;
  }
  part.geometry.applyMatrix4(part.bindMatrix.clone().invert().multiply(offset).multiply(part.bindMatrix));
  part.skeleton = to;
};

export const prepareRig = (model: Group, guest: boolean) => {
  model.updateMatrixWorld(true);
  if (guest) blendGuestWrists(model);
  // Conservative metre-space envelope for seated, walking and standing
  // poses, including the boom operator’s raised hands. Three can now cull
  // off-camera players without CPU-skinning every vertex to compute bounds.
  const envelope = new Sphere(new Vector3(0, .95, .07), 1.20);
  let reference: SkinnedMesh | undefined;
  const cuts: SkinnedMesh[] = [], skin: SkinnedMesh[] = [], replaced: SkinnedMesh[] = [];
  model.traverse(part => {
    if (!(part instanceof SkinnedMesh)) return;
    const name = (part.material as MeshStandardMaterial).name;
    // The fitted eyes and brows replace the original painted details.
    if (['Eye', 'Brown', 'Eyebrows', 'Hair_Brown'].includes(name)) { replaced.push(part); return; }
    styleCharacterMesh(part);
    alignBindings(part, reference ??= part);
    part.boundingSphere = envelope.clone().applyMatrix4(part.matrixWorld.clone().invert());
    if (name === 'Skin') {
      if (part.parent?.name.endsWith('_Body')) cuts.push(part);
      else skin.push(part);
    }
  });
  for (const part of replaced) part.removeFromParent();

  // Each interchangeable shirt includes its own arms. Fold the head and
  // exposed ankles into each cut once. No material changes during dressing.
  if (!cuts.length || !skin.length || ![...skin, ...cuts].every(part =>
    part.skeleton === cuts[0].skeleton && part.bindMatrix.equals(cuts[0].bindMatrix))) return;
  for (const cut of cuts) {
    cut.geometry = mergeGeometries([cut.geometry, ...skin.map(part => part.geometry)])!;
  }
  for (const part of skin) part.removeFromParent();
};

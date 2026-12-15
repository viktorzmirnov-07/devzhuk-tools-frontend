import {
  BufferAttribute, BufferGeometry, Color, Group, Matrix3,
  Mesh, MeshStandardMaterial, SkinnedMesh,
  Vector3, Vector4,
} from 'three';
import type { Scene } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createPreviewAvatar } from './pokerPreviewAvatar';
import { applyWardrobeFabric } from '../materials/pokerWardrobeFabric';
import { dealerZ, floorHeight } from '../environment/pokerFurniture';
import { makePokerScoreboard } from '../props/pokerScoreboard';

// Give the original fitted T-shirt a sharply cut waistcoat armhole. Split
// only the triangles crossing the seam; the white portion meets the sleeves.
const cutArmholes = (garment: BufferGeometry, shoulderHeight: number) => {
  const sourcePositions = garment.getAttribute('position');
  const sourceNormals = garment.getAttribute('normal');
  const sourceIndex = garment.getIndex()!;
  const positions: number[] = [], normals: number[] = [], colors: number[] = [];
  const waistcoat = new Color('#262833'), shirt = new Color('#eee9da');

  const readVertex = (index: number) => {
    const position = new Vector3().fromBufferAttribute(sourcePositions, index);
    const normal = new Vector3().fromBufferAttribute(sourceNormals, index);
    const halfWidth = .116 + Math.min(.040, Math.max(0, (shoulderHeight - position.y) * .24));
    return { position, normal, seamDistance: halfWidth - Math.abs(position.x) };
  };

  for (let offset = 0; offset < sourceIndex.count; offset += 3) {
    const triangle = [0, 1, 2].map(corner => readVertex(sourceIndex.getX(offset + corner)));
    for (const side of [-1, 1]) {
      const panel = [];
      for (let corner = 0; corner < 3; corner++) {
        const start = triangle[corner], end = triangle[(corner + 1) % 3];
        if (start.seamDistance * side >= 0) panel.push(start);
        if (start.seamDistance * end.seamDistance < 0) {
          const crossing = start.seamDistance / (start.seamDistance - end.seamDistance);
          panel.push({
            position: start.position.clone().lerp(end.position, crossing),
            normal: start.normal.clone().lerp(end.normal, crossing).normalize(),
          });
        }
      }
      const color = side > 0 ? waistcoat : shirt;
      for (let corner = 1; corner < panel.length - 1; corner++) {
        for (const vertex of [panel[0], panel[corner], panel[corner + 1]]) {
          vertex.position.toArray(positions, positions.length);
          vertex.normal.toArray(normals, normals.length);
          color.toArray(colors, colors.length);
        }
      }
    }
  }

  const tailored = new BufferGeometry();
  tailored.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  tailored.setAttribute('normal', new BufferAttribute(new Float32Array(normals), 3));
  tailored.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  tailored.setIndex(Array.from({ length: positions.length / 3 }, (_, index) => index));
  return tailored;
};

// Bake the fixed pose into one mesh. Seats retain their animated rigs, while
// the dealer needs neither bone uploads nor a draw for each piece of clothing.
const makeDealerFigure = () => {
  const actor = createPreviewAvatar({
    model: 'regular', skin: 'umber', hat: 'none', beard: 'none', glasses: 'none', outfit: 'midnight',
    garment: 'tee', hair: 'waves', hairColor: 'espresso',
  }, 'regular', 'dealer');
  const parts: BufferGeometry[] = [];
  const position = new Vector3(), normal = new Vector3(), skinNormal = new Vector4(), color = new Color();
  const normalMatrix = new Matrix3();
  actor.root.updateMatrixWorld(true);
  const eye = actor.getEye();
  // Preserve the fitted hat transform when the seated rig is baked away.
  const headSocket = new Group();
  headSocket.applyMatrix4(actor.headSocket.matrixWorld);
  const shoulderHeight = actor.root.getObjectByName('UpperArmR')!.getWorldPosition(new Vector3()).y;
  actor.root.traverseVisible(mesh => {
    if (!(mesh instanceof Mesh)) return;
    const geometry = mesh.geometry;
    const surface = mesh.material as MeshStandardMaterial;
    const source = geometry.getAttribute('position'), normals = geometry.getAttribute('normal');
    const tints = geometry.getAttribute('color');
    const armBones = mesh instanceof SkinnedMesh && surface.name === 'Skin'
      ? new Set(mesh.skeleton.bones.flatMap((bone, index) => /^(UpperArm|LowerArm)[RL]$/.test(bone.name) ? [index] : [])) : null;
    const bones = geometry.getAttribute('skinIndex'), weights = geometry.getAttribute('skinWeight');
    const positions = new Float32Array(source.count * 3), directions = new Float32Array(positions.length);
    const colors = new Float32Array(positions.length);
    normalMatrix.getNormalMatrix(mesh.matrixWorld);
    for (let i = 0; i < source.count; i++) {
      mesh.getVertexPosition(i, position).applyMatrix4(mesh.matrixWorld).toArray(positions, i * 3);
      normal.fromBufferAttribute(normals, i);
      if (mesh instanceof SkinnedMesh) {
        skinNormal.set(normal.x, normal.y, normal.z, 0);
        mesh.applyBoneTransform(i, skinNormal);
        normal.set(skinNormal.x, skinNormal.y, skinNormal.z);
      }
      normal.applyNormalMatrix(normalMatrix).toArray(directions, i * 3);
      if (tints && surface.vertexColors) color.fromBufferAttribute(tints, i).multiply(surface.color);
      else color.copy(surface.color);
      if (armBones) {
        let sleeveWeight = 0;
        for (let influence = 0; influence < 4; influence++) {
          if (armBones.has(bones.getComponent(i, influence))) sleeveWeight += weights.getComponent(i, influence);
        }
        if (sleeveWeight > .75) color.set('#eee9da');
      }
      color.toArray(colors, i * 3);
    }
    const part = new BufferGeometry();
    part.setAttribute('position', new BufferAttribute(positions, 3));
    part.setAttribute('normal', new BufferAttribute(directions, 3));
    part.setAttribute('color', new BufferAttribute(colors, 3));
    // A shared index format also covers the model's non-indexed accessory meshes.
    part.setIndex(geometry.index || Array.from({ length: source.count }, (_, index) => index));
    const waistcoat = surface.name === 'White';
    const shaped = waistcoat ? cutArmholes(part, shoulderHeight) : part;
    if (waistcoat) part.dispose();
    const pts = shaped.getAttribute('position'), panelColors = shaped.getAttribute('color');
    const uv = new Float32Array(pts.count * 2), pattern = new Float32Array(pts.count);
    for (let i = 0; i < pts.count; i++) {
      // Windowpane wool follows the tailored dark panels. The white shirt,
      // brass badge, hair and skin share this draw with full original colour.
      if (waistcoat && panelColors.getX(i) < .1) {
        pattern[i] = 1;
        uv[i * 2] = (pts.getX(i) + pts.getZ(i) * .36) / .093;
        uv[i * 2 + 1] = pts.getY(i) / .105;
      }
    }
    shaped.setAttribute('uv', new BufferAttribute(uv, 2));
    shaped.setAttribute('clothCoverage', new BufferAttribute(pattern, 1));
    parts.push(shaped);
  });
  actor.dispose();
  const uniform = new MeshStandardMaterial({ vertexColors: true, roughness: .83 });
  applyWardrobeFabric(uniform, 'blazer');
  uniform.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float clothCoverage; varying float vCloth;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvCloth = clothCoverage;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCloth;')
      .replace('#include <map_fragment>', 'diffuseColor.rgb *= mix(vec3(1.), texture2D(map, vMapUv).rgb, vCloth);');
  };
  const figure = new Mesh(mergeGeometries(parts)!, uniform);
  for (const part of parts) part.dispose();
  figure.castShadow = figure.receiveShadow = true;
  figure.name = 'House dealer in a waistcoat';
  figure.add(headSocket);
  return { figure, eye, headSocket };
};

export const createPokerDealer = (scene: Scene, chairTemplate: Group, ceilingY: number) => {
  const station = new Group();
  station.name = 'Dealer station';
  const { figure, eye, headSocket } = makeDealerFigure();
  figure.position.set(0, floorHeight, dealerZ);
  const chair = chairTemplate.clone();
  chair.visible = true;
  chair.position.copy(figure.position);
  station.add(chair, figure);
  figure.localToWorld(eye);
  const scoreboard = makePokerScoreboard(ceilingY);
  scene.add(station, scoreboard.board);
  return {
    eye, headSocket, screens: scoreboard.screens, update: scoreboard.update, tick: scoreboard.tick, setLamp: scoreboard.setLamp,
    dispose() {
      scoreboard.dispose();
      station.removeFromParent();
      figure.geometry.dispose(); figure.material.dispose();
    },
  };
};

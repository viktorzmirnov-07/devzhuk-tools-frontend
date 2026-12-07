import { Box3, Frustum, Group, InstancedMesh, Matrix4, Mesh, Vector3 } from 'three';
import type { BufferGeometry, Camera, Object3D } from 'three';
import { createPreviewAvatar } from './pokerPreviewAvatar';
import { samePokerAppearance, type PreviewAppearance } from '../../model/pokerPreviewAppearance';
import type { PokerFurniture } from '../environment/pokerFurniture';

export class PokerAvatar extends Group {
  private readonly chair: Group;
  readonly opaqueFurniture: Mesh[];
  private person?: ReturnType<typeof createPreviewAvatar>;
  private appearance?: PreviewAppearance;

  constructor(parent: Object3D, furniture: Pick<PokerFurniture, 'chair' | 'coaster'>) {
    super();
    this.chair = furniture.chair.clone();
    this.chair.visible = true;
    const coaster = furniture.coaster.clone();
    coaster.visible = true;
    // Contact shadows remain separate so Three can sort their transparent surfaces.
    this.opaqueFurniture = [coaster, ...this.chair.children.filter((child): child is Mesh =>
      child instanceof Mesh && !child.material.transparent)];
    this.add(coaster, this.chair);
    parent.add(this);
  }

  dress(appearance: PreviewAppearance) {
    if (!this.person || this.appearance?.model !== appearance.model) {
      const person = createPreviewAvatar(appearance, appearance.model);
      this.person?.dispose();
      this.person = person;
      this.add(person.root);
    } else if (!samePokerAppearance(this.appearance, appearance)) {
      this.person.setAppearance(appearance);
    }
    this.appearance = appearance;
  }

  setFirstPerson(value: boolean) {
    this.chair.visible = !value;
    this.person?.setFirstPerson(value);
  }

  setIdle(time: number | null, playerId: number) { this.person?.setIdle(time, playerId); }
  setSip(progress: number) { this.person?.setSipProgress(progress); }
  setDeparture(progress: number) { this.person?.setDeparture(progress, true); }
  placeName(out: Vector3) { this.person?.placeAboveHead(out); }
  getEye() { return this.person?.getEye() ?? null; }

  vacate() {
    this.person?.dispose();
    this.person = undefined;
    this.appearance = undefined;
  }
}

/** Use one draw per chair material when the camera contains every seat. Close views
 * use the original meshes so individual pieces can still be frustum-culled. */
export const createSeatFurnitureBatches = (scene: Object3D) => {
  const batches = new Map<BufferGeometry, InstancedMesh>();
  const bounds = new Box3(), clip = new Matrix4(), frustum = new Frustum();
  const corners = Array.from({ length: 8 }, () => new Vector3());
  let sources: Mesh[] = [];
  let enabled = false;
  let canBatch = false;

  const setEnabled = (value: boolean) => {
    if (enabled === value) return;
    enabled = value;
    for (const mesh of sources) mesh.visible = !value;
    for (const batch of batches.values()) batch.visible = value;
  };

  return {
    place(actors: PokerAvatar[]) {
      setEnabled(false);
      canBatch = actors.length > 1;
      if (!canBatch) { sources = []; return; }
      sources = actors.flatMap(actor => actor.opaqueFurniture);
      for (const batch of batches.values()) batch.count = 0;
      for (const mesh of sources) {
        let batch = batches.get(mesh.geometry);
        if (!batch) {
          batch = new InstancedMesh(mesh.geometry, mesh.material, 32);
          batch.name = 'Player seat furniture';
          batch.castShadow = mesh.castShadow;
          batch.receiveShadow = mesh.receiveShadow;
          batch.count = 0;
          batch.visible = false;
          scene.add(batch);
          batches.set(mesh.geometry, batch);
        }
        mesh.updateWorldMatrix(true, false);
        batch.setMatrixAt(batch.count++, mesh.matrixWorld);
      }
      bounds.makeEmpty();
      for (const batch of batches.values()) {
        batch.instanceMatrix.needsUpdate = true;
        batch.computeBoundingSphere();
        batch.computeBoundingBox();
        bounds.union(batch.boundingBox!);
      }
      corners.forEach((corner, i) => corner.set(
        i & 1 ? bounds.max.x : bounds.min.x, i & 2 ? bounds.max.y : bounds.min.y, i & 4 ? bounds.max.z : bounds.min.z));
    },
    updateView(camera: Camera, firstPerson: boolean) {
      if (!canBatch || firstPerson) { setEnabled(false); return; }
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      setEnabled(corners.every(corner => frustum.containsPoint(corner)));
    },
    dispose() {
      setEnabled(false);
      for (const batch of batches.values()) {
        batch.removeFromParent();
        batch.dispose();
      }
    },
  };
};

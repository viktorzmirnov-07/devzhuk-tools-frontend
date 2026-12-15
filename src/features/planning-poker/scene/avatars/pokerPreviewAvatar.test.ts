import { readFileSync } from 'node:fs';
import { FileLoader, Mesh, NoBlending, NormalBlending, SkinnedMesh, Vector3 } from 'three';
import { afterAll, beforeAll, expect, it, onTestFinished, vi } from 'vitest';
import * as fabric from '../materials/pokerWardrobeFabric';
import { tumbler } from './pokerPreviewAccessories';
import { createDepartureRoute } from './pokerDeparture';
import { baseTableHalfWidth, positionSeat } from '../environment/pokerFurniture';
import { roomHalfDepth } from '../environment/pokerEnvironment';
import {
  createPreviewAvatar, defaultPreviewAppearance, guestPreviewAppearance, loadPreviewAvatarModels, previewAppearanceOptions,
  releasePreviewAvatarModels, type PreviewAppearance,
} from './pokerPreviewAvatar';

beforeAll(async () => {
  // Decode the shipped GLBs with the real loader, without a web server or a canvas.
  vi.spyOn(FileLoader.prototype, 'load').mockImplementation((url, onLoad) => {
    const bytes = readFileSync('public' + url.split('?')[0]);
    onLoad?.(new Uint8Array(bytes).buffer);
  });
  vi.spyOn(fabric, 'loadWardrobeFabric').mockResolvedValue(undefined);
  await loadPreviewAvatarModels();
});

afterAll(() => {
  releasePreviewAvatarModels();
  vi.restoreAllMocks();
});

it('shares matching fittings while keeping eyes and fades independent and releasing the final copy', () => {
  const first = createPreviewAvatar(), second = createPreviewAvatar();
  onTestFinished(first.dispose);
  onTestFinished(second.dispose);
  const face = first.root.getObjectByName('Face') as Mesh;
  const peer = second.root.getObjectByName('Face') as Mesh;
  const disposed = vi.fn();
  face.geometry.addEventListener('dispose', disposed);
  expect(face.geometry).toBe(peer.geometry);
  expect(face.material).not.toBe(peer.material);
  expect((first.root.getObjectByName('Eyes') as Mesh).geometry)
    .not.toBe((second.root.getObjectByName('Eyes') as Mesh).geometry);
  first.setAppearance({ ...defaultPreviewAppearance, hair: 'ponytail', hat: 'none' });
  expect((first.root.getObjectByName('Face') as Mesh).geometry).not.toBe(peer.geometry);
  expect(disposed).not.toHaveBeenCalled();
  second.dispose();
  expect(disposed).toHaveBeenCalledOnce();
});

it.each([defaultPreviewAppearance, guestPreviewAppearance])(
  'fits the Santa hat to the $model head without changing another avatar or its original headwear',
  look => {
    const player = createPreviewAvatar(look, look.model), peer = createPreviewAvatar(look, look.model);
    onTestFinished(player.dispose);
    onTestFinished(peer.dispose);
    const geometry = (avatar: typeof player) => (avatar.root.getObjectByName('Face') as Mesh).geometry;
    const original = geometry(peer);
    expect(geometry(player)).toBe(original);
    const label = player.placeAboveHead(new Vector3());
    player.setAppearance({ ...look, santaHat: true });
    const fitted = geometry(player);
    expect(fitted).not.toBe(original);
    expect(fitted.boundingBox!.max.y).toBeGreaterThan(.39);
    expect(player.placeAboveHead(new Vector3()).y).toBeGreaterThan(label.y + .08);
    expect(geometry(peer)).toBe(original);
    player.setAppearance(look);
    expect(geometry(player)).toBe(original);
    expect(player.placeAboveHead(new Vector3()).y).toBeCloseTo(label.y);
  },
);

it.each([defaultPreviewAppearance, guestPreviewAppearance])(
  'keeps the $model silhouette inside the culling bounds through changing poses',
  look => {
    const avatar = createPreviewAvatar(look, look.model);
    onTestFinished(avatar.dispose);
    positionSeat(avatar.root, 0, baseTableHalfWidth);
    const vertex = new Vector3();
    const check = () => {
      avatar.root.updateMatrixWorld(true);
      avatar.root.traverseVisible(mesh => {
        if (!(mesh instanceof SkinnedMesh)) return;
        expect(mesh.frustumCulled).toBe(true);
        const bounds = mesh.boundingSphere!;
        let furthest = 0;
        for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
          mesh.getVertexPosition(i, vertex);
          furthest = Math.max(furthest, vertex.distanceTo(bounds.center));
        }
        expect(furthest).toBeLessThan(bounds.radius);
      });
    };
    check();
    avatar.setSipProgress(.48);
    check();
    const route = createDepartureRoute(avatar.root, baseTableHalfWidth, roomHalfDepth);
    avatar.setDeparture(.53, route.sample(.53));
    check();
    avatar.setDeparture(0);
    avatar.poseStanding('sound');
    check();
  },
);

it.each([defaultPreviewAppearance, guestPreviewAppearance])(
  'uses one skin palette and indexed meshes across all $model wardrobe cuts',
  look => {
    const avatar = createPreviewAvatar(look, look.model);
    onTestFinished(avatar.dispose);
    const original = avatar.getEye();
    const alternative: PreviewAppearance = look.model === 'regular'
      ? { ...look, hair: 'ponytail', glasses: 'hexagonal', hat: 'none' }
      : { ...look, hair: 'fade', glasses: 'hexagonal', beard: 'chinstrap' };
    const cuts = previewAppearanceOptions.garment.filter(g => g.model === look.model);
    for (const outfit of [look, ...cuts.map(({ id }) => ({ ...alternative, garment: id })),
      { ...alternative, hat: 'pom-beanie' } as const, look]) {
      avatar.setAppearance(outfit);
      avatar.root.updateMatrixWorld(true);
      const meshes: Mesh[] = [];
      avatar.root.traverseVisible(mesh => { if (mesh instanceof Mesh) meshes.push(mesh); });
      const rig = meshes.filter((mesh): mesh is SkinnedMesh => mesh instanceof SkinnedMesh);
      expect(new Set(rig.map(part => part.skeleton)).size).toBe(1);
      expect(rig.filter(part => !Array.isArray(part.material) && part.material.name === 'Skin')).toHaveLength(1);
      expect(meshes.some(mesh => mesh.name === 'Garment ' + outfit.garment)).toBe(true);
      expect(meshes.every(mesh => !!mesh.geometry.index)).toBe(true);
      expect(meshes.length).toBeLessThanOrEqual(11);
      expect(meshes.reduce((sum, mesh) => sum + mesh.geometry.attributes.position.count, 0)).toBeLessThan(11000);
      expect(meshes.every(mesh => mesh.geometry.attributes.position.array.every(Number.isFinite))).toBe(true);
      expect(avatar.getEye().distanceTo(original)).toBeLessThan(.0001);
    }
  },
);

it.each([defaultPreviewAppearance, guestPreviewAppearance])(
  'keeps the $model left wrist planted and brings the glass to the lips and back',
  look => {
    const avatar = createPreviewAvatar(look, look.model);
    onTestFinished(avatar.dispose);
    const part = (name: string) => avatar.root.getObjectByName(name)!;
    const wrist = part('HandL'), elbow = part('LowerArmR');
    const glass = part('Cocktail'), face = part('Face').parent!;
    const leftRest = wrist.getWorldPosition(new Vector3());
    const coaster = glass.position.clone();
    const neutralEye = avatar.getEye();
    const eyes = (part('Eyes') as Mesh).geometry.getAttribute('position');
    const restingLids = eyes.array.slice();
    const duration = 1800, step = 20;
    let longestContact = 0, contactStart = 0;
    for (let ms = 0; ms <= duration; ms += step) {
      avatar.setIdle(ms + 1200, 3);
      avatar.setSipProgress(ms / duration);
      if (ms === duration / 2) expect(eyes.array).not.toEqual(restingLids);
      const rim = glass.localToWorld(new Vector3(0, tumbler.height, -tumbler.radius));
      const lips = face.localToWorld(new Vector3(0, .031, .116));
      if (rim.distanceTo(lips) > .005 || glass.rotation.x > -.3) contactStart = ms + step;
      else longestContact = Math.max(longestContact, ms - contactStart);
      if (ms === step || ms === duration - step) expect(glass.position.distanceTo(coaster)).toBeLessThan(.005);
      expect(wrist.getWorldPosition(new Vector3()).distanceTo(leftRest)).toBeLessThan(.001);
      expect(elbow.getWorldPosition(new Vector3()).x).toBeLessThan(-.13);
    }
    expect(longestContact).toBeGreaterThanOrEqual(200);
    expect(glass.position.distanceTo(coaster)).toBeLessThan(.0001);
    expect(glass.rotation.x).toBeCloseTo(0);
    expect(avatar.getEye().distanceTo(neutralEye)).toBeGreaterThan(.0001);
    avatar.setIdle(null, 3);
    expect(avatar.getEye().distanceTo(neutralEye)).toBeLessThan(.0001);
    expect(eyes.array).toEqual(restingLids);
  },
);

it.each([defaultPreviewAppearance, guestPreviewAppearance])(
  'walks the $model rig to the door, leaves the glass behind and can resume the seated pose',
  look => {
    const avatar = createPreviewAvatar(look, look.model);
    onTestFinished(avatar.dispose);
    positionSeat(avatar.root, 0, baseTableHalfWidth);
    const route = createDepartureRoute(avatar.root, baseTableHalfWidth, roomHalfDepth);
    const world = (part: string) => avatar.root.getObjectByName(part)!.getWorldPosition(new Vector3());
    const coaster = world('Cocktail'), rest = avatar.getEye(), grip = world('HandR');
    const drink = avatar.root.getObjectByName('Cocktail')!;
    const drinkOpacity = () => drink.children.filter(part => part instanceof Mesh).map(part => part.material.opacity);
    const originalOpacity = drinkOpacity();
    const feet = [world('FootL').y, world('FootR').y];
    avatar.setSipProgress(.48);
    avatar.setDeparture(.11, route.sample(.11));
    expect(world('Cocktail').distanceTo(coaster)).toBeLessThan(.0001);
    expect(Math.abs(route.sample(.11).turn)).toBeGreaterThan(.9);
    expect(route.sample(.11).yaw).toBeCloseTo(0);
    let longestStride = 0;
    for (let ms = 850; ms < route.durationMs; ms += 40) {
      const progress = route.progress(ms);
      avatar.setDeparture(progress, route.sample(progress));
      const left = world('FootL'), right = world('FootR');
      expect(Math.abs(Math.min(left.y, right.y) - Math.min(...feet))).toBeLessThan(.004);
      longestStride = Math.max(longestStride, left.distanceTo(right));
      expect(world('Cocktail').distanceTo(coaster)).toBeLessThan(.0001);
    }
    expect(longestStride).toBeGreaterThan(.45);
    expect(avatar.getEye().z).toBeGreaterThan(roomHalfDepth - .55);
    const face = avatar.root.getObjectByName('Face') as Mesh;
    expect(face.material).toMatchObject({ transparent: true, blending: NormalBlending, depthWrite: false });
    expect(originalOpacity).toHaveLength(2);
    expect(drinkOpacity()).toEqual(originalOpacity);
    avatar.setDeparture(0);
    expect(face.material).toMatchObject({ transparent: false, blending: NoBlending, depthWrite: true, opacity: 1 });
    expect(avatar.getEye().distanceTo(rest)).toBeLessThan(.0001);
    expect(world('HandR').distanceTo(grip)).toBeLessThan(.0001);
  },
);

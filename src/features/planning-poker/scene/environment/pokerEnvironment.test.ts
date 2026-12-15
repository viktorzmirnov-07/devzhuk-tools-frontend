import { readFileSync } from 'node:fs';
import {
  Color, FileLoader, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, PerspectiveCamera, PlaneGeometry, PointLight, Raycaster, Scene, ShaderMaterial,
  SpotLight, Texture, TextureLoader, Vector3,
} from 'three';
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import { loadPreviewAvatarModels, releasePreviewAvatarModels } from '../avatars/pokerPreviewAvatar';
import { pokerDaylight, windowDirection } from '../controls/pokerDaylight';
import { createPropPicker } from '../controls/pokerRoomPicking';
import { createPokerClub } from '../controls/pokerClub';
import { setupPokerChristmas } from '../christmas/pokerDecorations';
import { releaseMeshes } from '../materials/pokerMaterials';
import * as fabric from '../materials/pokerWardrobeFabric';
import { daylightShadowLayer, makePokerEnvironment, pendantRailY, roomCeilingY, roomHalfDepth, roomHalfWidth } from './pokerEnvironment';
import { feltHeight, makePokerFurniture, tableHalfWidth } from './pokerFurniture';
import { makePendantLights } from './pokerTableLights';
import { cabinetTravelMs } from './pokerCabinet';
import { scoreboardLampY, scoreboardZ } from '../props/pokerScoreboardCase';
import { windowCleanerDuration } from './pokerWindowCleaner';
import { loungeWindow } from './pokerWindowExterior';

const noop = () => {};
beforeEach(() => {
  // Use real geometry and transforms without requiring a GPU or a canvas implementation.
  const gradient = () => ({ addColorStop: noop });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    createLinearGradient: gradient, createRadialGradient: gradient,
    arc: noop, beginPath: noop, clip: noop, closePath: noop, fill: noop, fillRect: noop,
    fillText: noop, lineTo: noop, moveTo: noop, rect: noop, restore: noop, rotate: noop,
    roundRect: noop, save: noop, scale: noop, stroke: noop, strokeRect: noop, translate: noop,
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(TextureLoader.prototype, 'load').mockImplementation(() => new Texture());
});
afterEach(() => vi.restoreAllMocks());

const room = () => {
  const scene = new Scene();
  const environment = makePokerEnvironment(scene, noop);
  onTestFinished(() => { environment.dispose(); releaseMeshes(scene); });
  const city = scene.getObjectByName('Lofts and skyline') as InstancedMesh;
  return { scene, environment, city };
};

it('keeps the lamps aligned over the felt and their light sources below the glass as the table grows', () => {
  const { scene, environment } = room();
  const lamps = makePendantLights(scene, environment.ceiling);
  const pair = environment.ceiling.children.filter(item => item.name === 'Ceiling pendant');
  const sources = scene.children.filter(item => item instanceof SpotLight);
  expect(pair).toHaveLength(2);
  expect(sources).toHaveLength(3);
  const centre = sources.find(item => item.position.x === 0)!;
  expect(centre.position.z).toBe(scoreboardZ);
  expect(centre.position.y).toBeCloseTo(scoreboardLampY - .01);
  for (const seat of [1, 7, 15, 31, 1]) {
    const width = tableHalfWidth(seat);
    environment.setHalfWidth(width);
    lamps.fit(width);
    expect(pair[0].position.x).toBeCloseTo(-pair[1].position.x);
    for (const { position } of pair) {
      expect(position.y).toBeCloseTo(pendantRailY);
      expect(position.z).toBe(0);
      expect(Math.abs(position.x)).toBeGreaterThan(width * .45);
      expect(Math.abs(position.x)).toBeLessThan(width - .25);
      const source = sources.find(item => item.position.x === position.x)!;
      expect(source.position.z).toBe(0);
      expect(source.position.y).toBeLessThan(position.y);
      expect(source.target.position.y).toBe(feltHeight);
      expect(source.target.position.z).toBe(0);
    }
  }
  lamps.setIntensity(0);
  expect(sources.every(item => item.intensity === 0)).toBe(true);
  lamps.setIntensity(1);
  expect(sources.every(item => item.intensity > 0)).toBe(true);
});

it('keeps three clickable arcade frames in order when the table grows and the wall stretches for phones', () => {
  const { scene, environment } = room();
  const camera = new PerspectiveCamera(45, 1.8, .01, 30);
  const props = Object.values(environment.arcadeFrames).map(mesh => ({ mesh, activate: noop }));
  const pick = createPropPicker(scene, camera, props);
  const middle = environment.arcadeFrames.snake;
  for (const width of [tableHalfWidth(0), tableHalfWidth(31)]) {
    environment.setHalfWidth(width);
    const center = middle.getWorldPosition(new Vector3());
    camera.position.copy(center); camera.position.z -= 2;
    camera.lookAt(center); camera.updateMatrixWorld();
    for (const stretch of [1, 1.65, 1]) {
      environment.setArcadeStretch(stretch);
      environment.update(camera, 0);
      scene.updateMatrixWorld();
      expect(middle.getWorldPosition(new Vector3())).toEqual(center);
      const pointed = (x: number, y: number) => {
        const point = center.clone().add(new Vector3(-x, y, 0)).project(camera);
        return pick(point.x, point.y)?.mesh;
      };
      expect(pointed(-.68, 0)).toBe(environment.arcadeFrames.blocks);
      expect(pointed(0, 0)).toBe(middle);
      expect(pointed(.68, 0)).toBe(environment.arcadeFrames['tic-tac-toe']);
      expect(pointed(.3, .37 * stretch)).toBe(middle);
      expect(pointed(0, .4 * stretch)).toBeUndefined();
    }
    // The prints disappear with the wall, including their interaction targets.
    const outside = new PerspectiveCamera();
    outside.position.z = roomHalfDepth + 1;
    environment.update(outside, 0);
    expect(pick(0, 0)).toBeNull();
  }
});

it('reuses one poster texture and only repaints for a changed match or the return to idle', () => {
  const { scene, environment } = room();
  const poster = scene.getObjectByName('Arcade posters') as Mesh;
  const texture = (poster.material as MeshStandardMaterial).map!;
  const initial = texture.version;
  environment.setArcadeBoard(null);
  expect(texture.version).toBe(initial);
  environment.setArcadeBoard('X...O....');
  environment.setArcadeBoard('X...O....');
  expect(texture.version).toBe(initial + 1);
  environment.setArcadeBoard(null);
  expect(texture.version).toBe(initial + 2);
});

it('submits only city blocks visible through the window and restores their transforms after an orbit', () => {
  const { scene, environment, city } = room();
  const camera = new PerspectiveCamera();
  const look = (x: number, z: number) => {
    camera.position.copy(environment.windowPane.localToWorld(new Vector3(x, 0, z)));
    environment.update(camera, 0);
    return city.instanceMatrix.array.slice(0, city.count * 16);
  };
  const front = look(0, 10);
  expect(city.count).toBeGreaterThan(0);
  expect(city.count).toBeLessThan(city.instanceMatrix.count / 2);
  const uploaded = city.instanceMatrix.version;
  look(0, 10);
  expect(city.instanceMatrix.version).toBe(uploaded);
  const side = look(5, 10);
  expect(side).not.toEqual(front);
  expect(look(0, 10)).toEqual(front);
  look(0, -2);
  expect(scene.getObjectByName('Library wall')!.visible).toBe(false);
  expect(look(0, 10)).toEqual(front);
});

it('admits sunlight only through the window when the camera cuts away the room and the table resizes', () => {
  const { scene, environment } = room();
  const camera = new PerspectiveCamera();
  const shell = scene.getObjectByName('Daylight shell') as Mesh;
  expect(shell.castShadow).toBe(true);
  expect(camera.layers.test(shell.layers)).toBe(false);
  const ray = new Raycaster();
  ray.layers.set(daylightShadowLayer);
  // Start one metre inside each tested surface and trace towards the actual sun.
  const trace = (surface: Vector3, hour: number) => {
    const sun = windowDirection(pokerDaylight(hour));
    ray.set(surface.clone().addScaledVector(sun, -1), sun);
    return ray.intersectObject(shell, false)[0]?.distance;
  };
  for (const table of [tableHalfWidth(0), tableHalfWidth(31), tableHalfWidth(0)]) {
    environment.setHalfWidth(table);
    const width = roomHalfWidth(table);
    for (const side of [-1, 1]) {
      camera.position.set(side * (width + 1), roomCeilingY + 1, -roomHalfDepth - 1);
      environment.update(camera, 0);
      scene.updateMatrixWorld(true);
      expect(environment.ceiling.visible).toBe(false);
      expect(scene.getObjectByName('Library wall')!.visible).toBe(false);
      expect(scene.getObjectByName(side > 0 ? 'Banquette wall' : 'Coffee wall')!.visible).toBe(false);
      // Raycaster ignores visibility, but Three's shadow pass skips hidden ancestors.
      let shellVisible = false;
      scene.traverseVisible(object => { if (object === shell) shellVisible = true; });
      expect(shellVisible).toBe(true);
      const hour = side > 0 ? 7 : 17;
      const pane = (x: number, y: number) => environment.windowPane.localToWorld(new Vector3(x, y, 0));
      expect(trace(pane(0, 0), hour)).toBeUndefined();
      // The window trim projects into the room and may intercept a ray before the plaster.
      expect(trace(pane(side * (loungeWindow.width / 2 + .1), 0), 12)).toBeLessThanOrEqual(1.001);
      expect(trace(pane(0, side * (loungeWindow.height / 2 + .1)), 12)).toBeLessThanOrEqual(1.001);
      const mullion = (side > 0 ? .23 : -.24) * loungeWindow.width;
      expect(trace(pane(mullion, 0), 12)).toBeLessThan(1);
      expect(trace(new Vector3(side * (width - .5), 1.5, -roomHalfDepth), 12)).toBeCloseTo(1);
      expect(trace(new Vector3(side * (width - .5), roomCeilingY, 0), 12)).toBeCloseTo(1);
      expect(trace(new Vector3(side * width, 1.5, 0), hour)).toBeCloseTo(1);
    }
  }
});

const christmasRoom = () => {
  vi.useFakeTimers();
  onTestFinished(() => { vi.useRealTimers(); });
  vi.setSystemTime(new Date('2026-12-14T21:59:59Z'));
  const { scene, environment, city } = room();
  const furniture = makePokerFurniture(scene, noop);
  const headSocket = new Object3D();
  scene.add(headSocket);
  const onPresent = vi.fn();
  const season = setupPokerChristmas(scene, furniture, environment, noop, onPresent, {
    walls: environment.walls, fridge: environment.fridge.target, headSocket,
  });
  onTestFinished(season.dispose);
  return { scene, environment, city, furniture, season, onPresent };
};

it('picks only the visible parcels and removes their targets when Christmas ends', () => {
  const { scene, environment, season, onPresent } = christmasRoom();
  const camera = new PerspectiveCamera(44, 1.85, .01, 30);
  const pick = createPropPicker(scene, camera, [], season.gifts);
  expect(season.gifts).toHaveLength(0);
  vi.advanceTimersByTime(1000);
  const tree = scene.getObjectByName('Christmas tree and presents')!;
  camera.position.set(.58, 3.44, 4.85);
  camera.lookAt(0, 1.26, 0);
  camera.updateMatrixWorld();
  environment.update(camera, 0);
  season.update(0, true, camera);
  scene.updateMatrixWorld();
  const parcel = tree.localToWorld(new Vector3(.42, .13, .57)).project(camera);
  const branches = tree.localToWorld(new Vector3(0, 1.5, 0)).project(camera);
  expect(pick(branches.x, branches.y)).toBeNull();
  const gift = pick(parcel.x, parcel.y);
  expect(gift?.mesh.name).toBe('Presents under the tree');
  gift?.activate();
  expect(onPresent).toHaveBeenCalledOnce();
  tree.visible = false;
  expect(pick(parcel.x, parcel.y)).toBeNull();
  tree.visible = true;
  vi.advanceTimersByTime(31 * 86400000);
  expect(season.gifts).toHaveLength(0);
  expect(pick(parcel.x, parcel.y)).toBeNull();
});

it('keeps the window, book, fridge, light switch and arcade games clickable at Christmas', () => {
  const { scene, environment, season } = christmasRoom();
  vi.advanceTimersByTime(1000);
  const camera = new PerspectiveCamera(45, 1.8, .01, 30);
  const targets = [environment.windowPane, environment.secretLever, environment.fridge.hit,
    environment.lightSwitch, ...Object.values(environment.arcadeFrames)];
  const pick = createPropPicker(scene, camera, targets.map(mesh => ({ mesh, activate: noop })));
  for (const target of targets) {
    camera.position.copy(target.localToWorld(new Vector3(0, 0, 1.9)));
    camera.lookAt(target.getWorldPosition(new Vector3()));
    camera.updateMatrixWorld();
    environment.update(camera, 0);
    season.update(0, true, camera);
    scene.updateMatrixWorld();
    expect(pick(0, 0)?.mesh === target, target.name).toBe(true);
  }
});

it('keeps the same point lights when an orbit hides the tree or the library wall', () => {
  const { scene, environment, season } = christmasRoom();
  const lights = () => {
    const visible: PointLight[] = [];
    scene.traverseVisible(item => { if (item instanceof PointLight) visible.push(item); });
    return visible;
  };
  const normal = lights();
  vi.advanceTimersByTime(1000);
  const winter = lights();
  expect(winter.length).toBe(normal.length + 2);
  const camera = new PerspectiveCamera();
  for (const position of [[4.46, 1.73, -2.91], [0, 1.5, -5.2], [0, 1.25, 1]]) {
    camera.position.fromArray(position);
    environment.update(camera, 1300);
    season.update(1300, false, camera);
    expect(lights().map(light => light.id)).toEqual(winter.map(light => light.id));
  }
  vi.setSystemTime(new Date('2027-01-14T22:00:00Z'));
  document.dispatchEvent(new Event('visibilitychange'));
  expect(lights()).toEqual(normal);
});

it('sets up and removes Christmas in the live room without replacing the table or its shared texture', () => {
  const { scene, environment, city, furniture, season } = christmasRoom();
  const { cardBack } = furniture, print = cardBack.image;
  const winter = environment.windowPane.material.uniforms.winter;
  const names = ['Christmas tree and presents', 'Library garlands and stockings', 'Christmas fireplace',
    'Woven star rug', 'Peppermint canes and wrapped sweets', 'Dealer Santa hat', 'Gingerbread house', 'Snow outside the window'];
  expect(names.every(name => !scene.getObjectByName(name))).toBe(true);
  expect(winter.value).toBe(false);
  vi.advanceTimersByTime(1000);
  expect(names.every(name => scene.getObjectByName(name))).toBe(true);
  expect(furniture.cardBack).toBe(cardBack);
  expect(cardBack.image).not.toBe(print);
  expect(winter.value).toBe(true);
  expect((city.material as ShaderMaterial).uniforms.winter.value).toBe(true);
  const snow = scene.getObjectByName('Snow outside the window') as Mesh;
  const fire = scene.getObjectByName('Flames in the grate') as Mesh;
  const clock = (snow.material as ShaderMaterial).uniforms.seconds;
  expect((fire.material as ShaderMaterial).uniforms.seconds).toBe(clock);
  const releaseSnow = vi.spyOn(snow.geometry, 'dispose');
  const camera = new PerspectiveCamera();
  const tree = scene.getObjectByName('Christmas tree and presents')!;
  camera.position.set(4.46, 1.73, -2.91);
  season.update(2345, false, camera);
  expect(clock.value).toBe(2.345);
  expect(tree.visible).toBe(false);
  camera.position.set(0, 1.25, 1);
  season.update(3000, true, camera);
  expect(clock.value).toBe(0);
  expect(tree.visible).toBe(true);
  const rug = scene.getObjectByName('Woven star rug') as Mesh;
  for (const seat of [0, 31, 5]) {
    const width = tableHalfWidth(seat);
    environment.setHalfWidth(width);
    season.fit(width);
    expect(tree.position.x - width).toBeGreaterThan(1.3);
    rug.geometry.computeBoundingBox();
    expect(rug.geometry.boundingBox!.max.x - width).toBeCloseTo(1.04, 1);
  }
  vi.setSystemTime(new Date('2027-01-14T22:00:00Z'));
  document.dispatchEvent(new Event('visibilitychange'));
  expect(names.every(name => !scene.getObjectByName(name))).toBe(true);
  expect(cardBack.image).toBe(print);
  expect(winter.value).toBe(false);
  expect((city.material as ShaderMaterial).uniforms.winter.value).toBe(false);
  expect(releaseSnow).toHaveBeenCalledOnce();
});

it('syncs apartment windows, sky and reading lamp without overriding the light switch', () => {
  const { scene, environment, city } = room();
  const lamp = scene.getObjectByProperty('isPointLight', true) as PointLight;
  const sky = environment.windowPane.material.uniforms;
  const buildings = (city.material as ShaderMaterial).uniforms;
  const horizon = sky.horizon.value as Color;
  environment.setDaylight(0, 0);
  const night = horizon.clone(), glow = lamp.intensity;
  expect(buildings.lamps.value).toBe(1);
  environment.setDaylight(1, 0);
  expect(horizon.b).toBeGreaterThan(night.b);
  expect(buildings.lamps.value).toBe(0);
  expect(lamp.intensity).toBeLessThan(glow);
  environment.setSwitchOff(true);
  environment.setDaylight(.4, 1, 1);
  expect(horizon.r).toBeGreaterThan(horizon.b);
  expect(sky.sunDirection.value.x).toBeGreaterThan(0);
  environment.setDaylight(.4, 1, -1);
  expect(buildings.sunDirection.value.x).toBeLessThan(0);
  expect(lamp.intensity).toBe(0);
  environment.setDaylight(0, 0);
  expect(horizon).toEqual(night);
  expect(lamp.intensity).toBe(0);
  environment.setSwitchOff(false);
  expect(lamp.intensity).toBe(glow);
});

it('draws the cleaner in front of the sky, keeps a steady grip and reuses the lift on replay', async () => {
  vi.spyOn(FileLoader.prototype, 'load').mockImplementation((url, onLoad) => {
    const bytes = readFileSync('public' + url.split('?')[0]);
    onLoad?.(new Uint8Array(bytes).buffer);
  });
  vi.spyOn(fabric, 'loadWardrobeFabric').mockResolvedValue(undefined);
  await loadPreviewAvatarModels();
  onTestFinished(releasePreviewAvatarModels);
  const { scene, environment } = room();
  environment.playWindowCleaner(0);
  expect(environment.updateWindowCleaner(2800, false)).toBe(true);
  const lift = scene.getObjectByName('Window washer lift')!;
  const card = lift.getObjectByName('Window cleaner question card')!;
  expect(card.renderOrder).toBeGreaterThan(environment.windowPane.renderOrder);
  const hand = lift.getObjectByName('Middle2L')!;
  const position = hand.getWorldPosition(new Vector3());
  environment.updateWindowCleaner(3900, false);
  expect(position.distanceTo(hand.getWorldPosition(new Vector3()))).toBeLessThan(.0001);
  expect(environment.updateWindowCleaner(windowCleanerDuration, false)).toBe(false);
  expect(lift.parent).toBeNull();
  environment.playWindowCleaner(10000);
  expect(environment.updateWindowCleaner(10001, true)).toBe(true);
  expect(scene.getObjectByName('Window washer lift')).toBe(lift);
});

const triangles = (group: Object3D) => {
  let total = 0;
  group.traverse(mesh => {
    if (mesh instanceof Mesh && mesh.visible) {
      const vertices = mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count;
      total += vertices / 3 * (mesh instanceof InstancedMesh ? mesh.count : 1);
    }
  });
  return total;
};

it('keeps both throw pillows in one draw resting on the bench', () => {
  const { scene } = room();
  const pillows = scene.getObjectByName('Banquette throw pillows') as Mesh;
  expect(pillows.geometry.index!.count / 3).toBeLessThanOrEqual(512);
  expect(pillows.children.every(item => item instanceof Mesh && !item.material.visible)).toBe(true);
  pillows.geometry.computeBoundingBox();
  const { min, max } = pillows.geometry.boundingBox!;
  expect(min.y).toBeCloseTo(.464);
  expect(min.z).toBeCloseTo(.274);
  expect(max.x).toBeLessThan(1.37);
  expect(min.x).toBeGreaterThan(-1.37);
});

it('picks the visible couch cushions in screen order on either side of the revolving wall', () => {
  const { scene, environment } = room();
  const { cabinet } = environment;
  const { left, right, backLeft, backRight } = cabinet;
  const pivot = scene.getObjectByName('Revolving panel')!;
  const camera = new PerspectiveCamera(65, 1.8, .01, 30);
  const targets = [left, right, backLeft, backRight];
  const pick = createPropPicker(scene, camera, [...targets, cabinet.note].map(mesh => ({ mesh, activate: noop })));
  const point = (mesh: Mesh) => {
    scene.updateMatrixWorld();
    const p = mesh.getWorldPosition(new Vector3()).project(camera);
    return pick(p.x, p.y)?.mesh;
  };
  for (const table of [tableHalfWidth(0), tableHalfWidth(31)]) {
    environment.setHalfWidth(table);
    const x = roomHalfWidth(table);
    camera.position.set(x - 3, 1.56, 0);
    camera.lookAt(x, 1, 0);
    camera.updateMatrixWorld();
    environment.update(camera, 0);
    expect(left.getWorldPosition(new Vector3()).project(camera).x).toBeLessThan(0);
    expect(right.getWorldPosition(new Vector3()).project(camera).x).toBeGreaterThan(0);
    expect(point(left)).toBe(left);
    expect(point(right)).toBe(right);
    expect(cabinet.back.visible).toBe(false);
    expect(cabinet.update(true, 0, false)).toBe(true);
    expect(cabinet.update(true, cabinetTravelMs / 2, false)).toBe(true);
    expect(pivot.rotation.y).toBeCloseTo(Math.PI / 2);
    expect(cabinet.ready).toBe(false);
    for (const target of targets) expect(point(target)).toBeUndefined();
    expect(cabinet.update(true, cabinetTravelMs, false)).toBe(false);
    expect(pivot.rotation.y).toBeCloseTo(Math.PI);
    expect(cabinet.ready).toBe(true);
    expect(cabinet.back.visible).toBe(true);
    expect(backLeft.getWorldPosition(new Vector3()).project(camera).x).toBeLessThan(0);
    expect(backRight.getWorldPosition(new Vector3()).project(camera).x).toBeGreaterThan(0);
    expect(point(backLeft)).toBe(backLeft);
    expect(point(backRight)).toBe(backRight);
    expect(point(cabinet.note)).toBe(cabinet.note);
    camera.position.set(x - .64, .70, 0);
    environment.update(camera, cabinetTravelMs);
    expect(pivot.visible).toBe(false);
    camera.position.set(x + 1, 1, 0);
    environment.update(camera, cabinetTravelMs);
    expect(point(backLeft)).toBeUndefined();
    expect(point(backRight)).toBeUndefined();
    expect(cabinet.update(false, cabinetTravelMs, true)).toBe(false);
    expect(cabinet.back.visible).toBe(false);
    expect(cabinet.ready).toBe(false);
    expect(pivot.rotation.y).toBe(0);
  }
});

it('turns either couch with the same sequence and keeps the note and refrigerator local', () => {
  const { environment } = room();
  const { cabinet, fridge } = environment;
  const turn = vi.fn(), inspect = vi.fn();
  const club = createPokerClub(new PerspectiveCamera(), environment, turn, inspect);
  const tap = (target: Mesh) => club.props.find(prop => prop.mesh === target)!.activate();
  const sequence = (left: Mesh, right: Mesh) => [left, right, left, left].forEach(tap);
  club.sync(false, true, 0);
  tap(cabinet.note);
  tap(fridge.hit);
  expect(inspect).not.toHaveBeenCalled();
  sequence(cabinet.left, cabinet.right);
  expect(turn).toHaveBeenCalledExactlyOnceWith(true);
  club.sync(true, false, 1);
  club.update(1, false, 800, 600);
  sequence(cabinet.left, cabinet.right);
  tap(cabinet.note);
  expect(inspect).not.toHaveBeenCalled();
  expect(turn).toHaveBeenCalledOnce();
  club.update(cabinetTravelMs + 1, false, 800, 600);
  tap(cabinet.note);
  tap(fridge.hit);
  expect(inspect).toHaveBeenCalledExactlyOnceWith('note');
  sequence(cabinet.backLeft, cabinet.backRight);
  expect(turn.mock.calls).toEqual([[true], [false]]);
  const sign = fridge.target.parent!.getObjectByName('Out of order fridge sign') as Mesh<PlaneGeometry, MeshStandardMaterial>;
  const version = sign.material.map!.version;
  club.focus('note', true, 3000);
  expect(sign.name).toBe('Open fridge sign');
  expect(sign.material.map!.version).toBe(version + 1);
  club.focus(null, true, 3200);
  expect(sign.material.map!.version).toBe(version + 1);
  tap(fridge.hit);
  expect(inspect).toHaveBeenLastCalledWith('fridge');
  club.focus('fridge', true, 3300);
  club.update(3300, false, 800, 600);
  expect(club.shadowsMoving).toBe(true);
  club.update(4500, false, 800, 600);
  expect(club.shadowsMoving).toBe(false);
  expect(club.moving).toBe(true); // The rat still moves inside the open fridge.
  club.focus(null, true, 4600);
  club.update(4600, false, 800, 600);
  expect(club.shadowsMoving).toBe(true);
  club.update(5700, false, 800, 600);
  expect(club.shadowsMoving).toBe(false);
  expect(club.moving).toBe(false);
});

it('reverses a moving panel without a jump and honors reduced motion mid-turn', () => {
  const { scene, environment: { cabinet } } = room();
  const pivot = scene.getObjectByName('Revolving panel')!;
  cabinet.update(true, 0, false);
  const halfway = cabinetTravelMs / 2;
  cabinet.update(true, halfway, false);
  const angle = pivot.rotation.y;
  cabinet.update(false, halfway, false);
  expect(pivot.rotation.y).toBe(angle);
  expect(cabinet.update(false, halfway + 100, false)).toBe(true);
  expect(pivot.rotation.y).toBeLessThan(angle);
  expect(cabinet.update(true, halfway + 200, true)).toBe(false);
  expect(cabinet.ready).toBe(true);
  expect(pivot.rotation.y).toBeCloseTo(Math.PI);
});

it('keeps the chair and full-size table geometry within the scene budget', () => {
  const scene = new Scene();
  const furniture = makePokerFurniture(scene, noop);
  onTestFinished(() => releaseMeshes(scene));
  const seat = triangles(furniture.chair) + furniture.coaster.geometry.index!.count / 3;
  expect(seat).toBeGreaterThan(0);
  expect(seat).toBeLessThan(1000);
  const table = scene.getObjectByName('Walnut card table')!;
  const minimum = triangles(table);
  furniture.setHalfWidth(tableHalfWidth(31));
  expect(triangles(table)).toBeGreaterThan(minimum);
  expect(triangles(table)).toBeLessThan(6000);
  furniture.setHalfWidth(tableHalfWidth(0));
  expect(triangles(table)).toBe(minimum);
});

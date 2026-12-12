import {
  BoxGeometry, CanvasTexture, CylinderGeometry, Group, MathUtils, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, SRGBColorSpace, Vector2, Vector3,
} from 'three';
import type { Color, Material } from 'three';
import { createPreviewAvatar } from '../avatars/pokerPreviewAvatar';
import { guestPreviewAppearance } from '../../model/pokerPreviewAppearance';
import { Sculpture, type Point } from '../avatars/pokerPreviewAccessories';

export const windowCleanerDuration = 7200;

type ExteriorLight = { ambient: Color; sun: Color; sunDirection: Vector3 };

const makeCleaner = (aperture: Group, halfSize: Vector2, light: ExteriorLight) => {
  const lift = new Group();
  lift.name = 'Window washer lift';
  const actor = createPreviewAvatar({
    ...guestPreviewAppearance, garment: 'overshirt', outfit: 'ochre', hat: 'cap', glasses: 'none', beard: 'stubble',
  }, 'guest');
  actor.poseStanding('sound');
  actor.root.name = 'Window cleaner';
  actor.root.updateMatrixWorld(true);
  const point = new Vector3();
  let sole = Infinity;
  actor.root.getObjectByName('Casual_Feet')!.traverseVisible(part => {
    if (!(part instanceof Mesh)) return;
    for (let i = 0; i < part.geometry.attributes.position.count; i++) {
      sole = Math.min(sole, part.localToWorld(part.getVertexPosition(i, point)).y);
    }
  });
  actor.root.position.y -= sole;
  actor.root.updateMatrixWorld(true);
  const eyeHeight = actor.getEye().y;
  const grip = (side: 'L' | 'R') => {
    return actor.root.getObjectByName('Middle2' + side)!.getWorldPosition(new Vector3())
      .lerp(actor.root.getObjectByName('Middle4' + side)!.getWorldPosition(new Vector3()), .5);
  };

  const scaffold = new Sculpture();
  const unitBox = new BoxGeometry(), unitTube = new CylinderGeometry(1, 1, 1, 12);
  const metal = '#859394', steel = '#59686a', safety = '#eabb48', rubber = '#293633';
  const box = (at: Point, size: Point, color: string, turn: Point = [0, 0, 0]) => {
    scaffold.shape(unitBox, color, at, size, turn);
  };
  const post = (at: Point, radius: number, height: number, color: string) => {
    scaffold.shape(unitTube, color, at, [radius, height, radius]);
  };
  // Suspended aluminum stage with a grating floor, kick plate, hoists and wire ropes.
  box([0, -.045, 0], [1.76, .09, .70], steel);
  for (let i = -9; i <= 9; i++) box([i * .09, .002, 0], [.024, .012, .62], metal);
  for (const z of [-.34, .34]) {
    box([0, .057, z], [1.76, .11, .026], safety);
    box([0, .55, z], [1.71, .029, .026], metal);
    box([0, .91, z], [1.74, .034, .034], steel);
    for (const x of [-.84, .84]) post([x, .46, z], .018, .92, metal);
  }
  for (const x of [-.84, .84]) {
    box([x, .91, 0], [.034, .034, .70], steel);
    box([x, .65, .03], [.17, .27, .25], safety);
    for (const y of [.59, .65, .71]) box([x, y, .158], [.11, .024, .005], rubber, [0, 0, -.32]);
    post([x, 3.3, 0], .009, 5.55, steel);
    post([x + .055, 3.3, -.06], .005, 5.55, metal);
  }
  scaffold.profile([[.094, 0], [.121, .22], [.125, .23], [.116, .23], [.111, .215]],
    '#267a78', [.52, .009, .02], [1, 1, 1]);
  scaffold.curve([[.405, .226, .02], [.44, .32, .02], [.54, .355, .02], [.635, .226, .02]], .006, steel);
  // The squeegee and estimate card meet the standing rig's curled fingers.
  const hand = grip('R');
  post([hand.x, hand.y + .05, hand.z], .018, .22, '#2e7b76');
  post([hand.x, hand.y + .135, hand.z], .021, .023, safety);
  box([hand.x, hand.y + .16, hand.z], [.36, .033, .034], metal, [0, 0, -.08]);
  box([hand.x, hand.y + .184, hand.z], [.38, .025, .018], rubber, [0, 0, -.08]);
  unitBox.dispose(); unitTube.dispose();
  const hardware = scaffold.finish(new MeshStandardMaterial({ vertexColors: true, roughness: .68 }));
  hardware.name = 'Suspended cleaning platform and squeegee';

  const canvas = document.createElement('canvas'); canvas.width = 192; canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff5d9'; ctx.beginPath(); ctx.roundRect(1, 1, 190, 254, 14); ctx.fill();
  ctx.strokeStyle = '#376366'; ctx.lineWidth = 6; ctx.beginPath(); ctx.roundRect(9, 9, 174, 238, 9); ctx.stroke();
  ctx.fillStyle = '#163d40'; ctx.font = '900 174px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 96, 131); ctx.font = 'bold 31px serif'; ctx.fillText('♠', 30, 34);
  ctx.translate(162, 221); ctx.rotate(Math.PI); ctx.fillText('♠', 0, 0);
  const print = new CanvasTexture(canvas); print.colorSpace = SRGBColorSpace; print.anisotropy = 4;
  const card = new Mesh(new PlaneGeometry(.32, .43).translate(.105, -.155, .022),
    new MeshBasicMaterial({ map: print, alphaTest: .45, toneMapped: false }));
  card.name = 'Window cleaner question card';
  card.position.copy(grip('L')); card.position.z += .024;
  lift.add(actor.root, hardware, card);
  // The library furniture is rescaled to fit the multiplayer wall. Keep the cleaner life size.
  const scale = 1 / aperture.getWorldScale(point).y;
  lift.scale.setScalar(scale);
  lift.position.set(-.12, 0, -.56 * scale);
  const parkedY = .07 - eyeHeight * scale;

  // Clip every outside fragment to the same aperture as the city. The wall can be cut
  // away in orbit, so depth testing the plaster alone cannot contain a moving scaffold.
  const windowFromWorld = aperture.matrixWorld.clone().invert();
  const materials = new Set<Material>();
  lift.traverse(part => {
    if (!(part instanceof Mesh)) return;
    part.castShadow = part.receiveShadow = false;
    for (const m of Array.isArray(part.material) ? part.material : [part.material]) materials.add(m);
  });
  for (const material of materials) {
    const lit = material instanceof MeshStandardMaterial;
    material.onBeforeCompile = shader => {
      shader.uniforms.windowFromWorld = { value: windowFromWorld };
      shader.uniforms.windowHalfSize = { value: halfSize };
      shader.uniforms.cityAmbient = { value: light.ambient };
      shader.uniforms.citySun = { value: light.sun };
      shader.uniforms.citySunDirection = { value: light.sunDirection };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
        uniform mat4 windowFromWorld;
        varying vec3 panePoint, paneEye;`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          panePoint = (windowFromWorld * modelMatrix * vec4(transformed, 1.)).xyz;
          paneEye = (windowFromWorld * vec4(cameraPosition, 1.)).xyz;`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec2 windowHalfSize;
        uniform vec3 cityAmbient, citySun, citySunDirection;
        varying vec3 panePoint, paneEye;`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          vec3 toPane = panePoint - paneEye;
          if (paneEye.z <= 0. || toPane.z >= 0.) discard;
          if (any(greaterThan(abs(paneEye.xy - toPane.xy * paneEye.z / toPane.z), windowHalfSize))) discard;`);
      if (lit) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 n = inverseTransformDirection(normal, viewMatrix);
        float sunlight = max(dot(n,citySunDirection),0.);
        // Warm light from the lounge keeps his expression readable after dark.
        vec3 spill = vec3(.36,.265,.17) * max(n.z,0.);
        outgoingLight = diffuseColor.rgb * (cityAmbient + citySun * sunlight + spill);
        #include <opaque_fragment>`);
    };
    material.toneMapped = false;
  }
  return {
    lift,
    pose(elapsed: number, reduced: boolean) {
      actor.setIdle(reduced ? null : elapsed, 4);
      const height = reduced ? 1 : MathUtils.smoothstep(elapsed, 0, 1800) * (1 - MathUtils.smoothstep(elapsed, 4850, windowCleanerDuration));
      lift.position.y = parkedY - (1 - height) * 3.3 * scale;
      const reveal = reduced ? 1 : MathUtils.smoothstep(elapsed, 1400, 2300) * (1 - MathUtils.smoothstep(elapsed, 4750, 5400));
      card.rotation.y = 1.45 * (1 - reveal) - .08;
      card.rotation.z = -.065 * reveal;
    },
    dispose() {
      lift.removeFromParent();
      actor.dispose(); hardware.geometry.dispose(); hardware.material.dispose();
      card.geometry.dispose(); card.material.dispose(); print.dispose();
    },
  };
};

export const windowCleanerVisit = (aperture: Group, halfSize: Vector2, light: ExteriorLight) => {
  let cleaner: ReturnType<typeof makeCleaner> | undefined, start: number | null = null;
  return {
    play(startedAt: number) { start = startedAt; },
    update(now: number, reducedMotion: boolean) {
      if (start === null) return false;
      const elapsed = Math.max(0, now - start);
      if (elapsed >= windowCleanerDuration) {
        start = null;
        cleaner?.lift.removeFromParent();
        return false;
      }
      cleaner ??= makeCleaner(aperture, halfSize, light);
      if (!cleaner.lift.parent) aperture.add(cleaner.lift);
      cleaner.pose(elapsed, reducedMotion);
      return true;
    },
    dispose() { cleaner?.dispose(); },
  };
};

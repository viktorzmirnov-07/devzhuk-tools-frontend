import {
  BufferGeometry, Color, CylinderGeometry, Euler, Float32BufferAttribute, Group, LineBasicMaterial, LineSegments,
  MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3,
} from 'three';
import type { PerspectiveCamera, Scene } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Point = [number, number, number];
const up = new Vector3(0, 1, 0);

const makeSpider = () => {
  const parts: BufferGeometry[] = [];
  const sphere = new SphereGeometry(1, 14, 10);
  const transform = new Matrix4(), axis = new Vector3(), position = new Vector3(), scale = new Vector3();
  const rotation = new Quaternion(), color = new Color();
  const add = (part: BufferGeometry, tint: string) => {
    part.applyMatrix4(transform);
    const count = part.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    color.set(tint);
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
    part.setAttribute('color', new Float32BufferAttribute(colors, 3));
    parts.push(part);
  };
  const oval = (center: Point, size: Point, tint: string) => {
    transform.compose(position.fromArray(center), rotation.identity(), scale.fromArray(size));
    add(sphere.clone(), tint);
  };
  const limb = (from: Vector3, to: Vector3, startRadius: number, endRadius: number, tint: string) => {
    axis.subVectors(to, from);
    const length = axis.length();
    rotation.setFromUnitVectors(up, axis.normalize());
    transform.compose(position.lerpVectors(from, to, .5), rotation, scale.setScalar(1));
    add(new CylinderGeometry(endRadius, startRadius, length, 7, 1, true), tint);
  };
  // An orb-weaver resting head down. Its paired legs reach forward, out and back
  // in four distinct sets; the ochre bands keep their bends legible on the plaster.
  oval([0, .039, .046], [.038, .058, .033], '#533d34');
  oval([0, -.028, .043], [.030, .031, .023], '#392b28');
  oval([0, .040, .077], [.004, .021, .0024], '#e1ba88');
  for (const sign of [-1, 1]) {
    oval([sign * .009, .044, .076], [.006, .0038, .0021], '#e1ba88');
    oval([sign * .015, .025, .0745], [.0038, .007, .0024], '#b68b68');
    for (const [x, y, z, radius] of [[.0095, -.047, .057, .008], [.022, -.039, .053, .0048], [.025, -.028, .054, .0038], [.018, -.019, .060, .0028]]) {
      oval([sign * x, y, z], [radius, radius, radius * .9], '#181c1e');
      oval([sign * x - radius * .23, y + radius * .25, z + radius * .78], [radius * .26, radius * .27, radius * .18], '#eae1ce');
    }
    oval([sign * .013, -.059, .039], [.0075, .012, .008], '#735547');
    oval([sign * .025, -.061, .042], [.0065, .009, .006], '#392e2a');
    const feet: Point[][] = [
      [[.021, -.038, .037], [.064, -.077, .078], [.099, -.112, .04], [.135, -.132, .006]],
      [[.025, -.027, .037], [.079, -.041, .075], [.128, -.073, .036], [.165, -.077, .006]],
      [[.025, -.016, .036], [.081, .006, .070], [.126, .012, .034], [.161, .034, .005]],
      [[.023, -.005, .036], [.064, .051, .073], [.099, .093, .038], [.137, .121, .005]],
    ];
    for (const points of feet) {
      const [base, knee, ankle, tip] = points.map(([x, y, z]) => new Vector3(sign * x, y, z));
      limb(base, knee, .0059, .0069, '#48342c');
      limb(knee, ankle, .0065, .0040, '#644a3c');
      limb(ankle, tip, .0043, .0011, '#3c302c');
      oval(knee.toArray(), [.0071, .0071, .0071], '#8d6950');
      limb(knee.clone().lerp(ankle, .60), knee.clone().lerp(ankle, .73), .0054, .0051, '#be9467');
    }
  }
  sphere.dispose();
  const geometry = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  const rest = geometry.getAttribute('position'), feet = rest.clone();
  for (let i = 0; i < rest.count; i++) {
    const x = rest.getX(i), y = rest.getY(i);
    const flex = MathUtils.smoothstep(Math.abs(x), .036, .16);
    feet.setXYZ(i, x * (1 - .12 * flex), y * (1 + .13 * flex), rest.getZ(i) + .065 * flex);
  }
  geometry.morphAttributes.position = [feet];
  const posed = geometry.clone();
  posed.setAttribute('position', feet);
  posed.computeVertexNormals();
  geometry.morphAttributes.normal = [posed.getAttribute('normal')];
  posed.dispose();
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: .55, metalness: .03 });
  const spider = new Mesh(geometry, material);
  spider.name = 'Orb-weaver';
  return spider;
};

const makeWeb = () => {
  // A partial fan of catching silk, with sag between the radial strands.
  const anchors: Point[] = [[-.29, .19, .004], [-.20, .37, .003], [.04, .43, .009], [.30, .38, .012],
    [.35, .13, .008], [.29, -.13, .003], [.12, -.22, .003], [-.14, -.18, .005], [-.26, -.04, .003]];
  const vertices: number[] = [];
  const hub = new Vector3(.009, .031, .018), start = new Vector3(), end = new Vector3(), mid = new Vector3();
  const points = anchors.map(point => new Vector3(...point));
  for (let i = 0; i < points.length; i++) {
    const next = (i + 1) % points.length;
    vertices.push(...hub.toArray(), ...points[i].toArray());
    for (let row = 1; row < 7; row++) {
      if ((row === 5 && i === 5) || (row > 4 && i === 7)) continue;
      const radius = (row + .10 * Math.sin(i * 1.7 + row)) / 7;
      start.lerpVectors(hub, points[i], radius);
      end.lerpVectors(hub, points[next], (row + .10 * Math.sin(next * 1.7 + row)) / 7);
      mid.lerpVectors(start, end, .5);
      mid.y -= .0055 * radius;
      vertices.push(...start.toArray(), ...mid.toArray(), ...mid.toArray(), ...end.toArray());
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  const silk = new LineSegments(geometry, new LineBasicMaterial({ color: '#e3ddc6', transparent: true, opacity: .43, depthWrite: false }));
  silk.name = 'Corner cobweb';
  return silk;
};

export const createCornerSpider = (scene: Scene, coffeeWall: Group, getLocalEye: () => Vector3 | null) => {
  // Coffee-wall local +X runs towards the library and +Z faces into the room.
  const home = new Group();
  home.name = 'Spider corner';
  home.position.set(3.16, 2.56, .035);
  coffeeWall.add(home);
  const spider = makeSpider(), web = makeWeb();
  const restAngle = -.24;
  spider.rotation.z = restAngle;
  home.add(web, spider);
  // A generous pick surface costs no draw and leaves ray occlusion to the room.
  const target = new Mesh(new SphereGeometry(1, 12, 8), new MeshBasicMaterial({ visible: false }));
  target.name = 'Corner spider';
  target.scale.set(.207, .173, .107);
  target.position.z = .023;
  home.add(target);

  let started: number | null = null, wasFirstPerson: boolean | undefined;
  const origin = new Vector3(), destination = new Vector3(), heading = new Vector3();
  const homeRotation = new Quaternion(), landingRotation = new Quaternion();
  const lensTilt = new Quaternion().setFromEuler(new Euler(-.38, .12, -.20));
  const browTilt = new Quaternion().setFromEuler(new Euler(-.18, .05, -.39));
  const settle = () => {
    home.add(spider);
    spider.position.set(0, 0, 0);
    spider.rotation.set(0, 0, restAngle);
    spider.scale.setScalar(1);
    spider.morphTargetInfluences![0] = 0;
    target.visible = true;
    started = null;
    wasFirstPerson = undefined;
  };
  return {
    target,
    jump(now: number) {
      if (started !== null) return;
      started = now;
      target.visible = false;
    },
    update(now: number, camera: PerspectiveCamera, firstPerson: boolean, reducedMotion: boolean) {
      if (started === null) return false;
      const t = Math.max(0, now - started);
      if (wasFirstPerson !== undefined && wasFirstPerson !== firstPerson) { settle(); return false; }
      wasFirstPerson = firstPerson;
      if (reducedMotion) {
        if (t >= 480 || spider.parent !== home) { settle(); return false; }
        spider.morphTargetInfluences![0] = Math.sin(t / 480 * Math.PI) * .42;
        return true;
      }
      if (t >= 1620) { settle(); return false; }
      if (t < 140) {
        spider.morphTargetInfluences![0] = t / 140 * .65;
        return true;
      }
      if (spider.parent === home) {
        spider.getWorldPosition(origin);
        spider.getWorldQuaternion(homeRotation);
        scene.add(spider);
      }
      if (firstPerson) {
        // Keep the whole silhouette clear of the near plane, including portrait phones.
        const span = 2 * Math.tan(MathUtils.degToRad(camera.fov * .5)) * Math.min(1, camera.aspect);
        const depth = Math.max(camera.near + .17, .33 / (.69 * span));
        destination.set(.008, -.004, -depth).applyQuaternion(camera.quaternion).add(camera.position);
        landingRotation.copy(camera.quaternion).multiply(lensTilt);
      } else {
        const eye = getLocalEye();
        if (!eye) { settle(); return false; }
        heading.set(-eye.x, 0, -eye.z).normalize();
        destination.copy(eye).addScaledVector(heading, .018);
        destination.y += .018;
        landingRotation.setFromAxisAngle(up, Math.atan2(heading.x, heading.z)).multiply(browTilt);
      }
      const arrival = MathUtils.clamp((t - 140) / 340, 0, 1);
      const retreat = MathUtils.smoothstep(t, 855, 1620);
      const travel = (1 - (1 - arrival) ** 2) * (1 - retreat);
      spider.position.lerpVectors(origin, destination, travel);
      spider.position.y += Math.sin(travel * Math.PI) * .55;
      spider.quaternion.slerpQuaternions(homeRotation, landingRotation, travel);
      spider.scale.setScalar(firstPerson ? 1 : 1 - .32 * travel);
      spider.morphTargetInfluences![0] = (.55 + .40 * Math.sin((t - 140) / 100)) * travel + .65 * (1 - arrival);
      return true;
    },
    dispose() {
      spider.removeFromParent();
      home.removeFromParent();
      for (const mesh of [spider, target, web]) { mesh.geometry.dispose(); mesh.material.dispose(); }
    },
  };
};

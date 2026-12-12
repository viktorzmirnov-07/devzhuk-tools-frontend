import { CurvePath, LineCurve3, MathUtils, QuadraticBezierCurve3, Vector3, type Object3D } from 'three';

const riseMs = 820;
const walkStart = .29;
const metresPerSecond = 1.32;
const travelMs = (distance: number) => distance / metresPerSecond * 1000;

/** Leave the place setting behind. Build the route once in the chair's frame,
 * with rounded corners outside the backs of the other occupied chairs. */
export const createDepartureRoute = (seat: Object3D, halfWidth: number, entryZ: number) => {
  const { x, z } = seat.position;
  const side = x < 0 ? -1 : 1;
  const aisle = side * (halfWidth + 1);
  const stops = [new Vector3()];
  const up = new Vector3(0, 1, 0);
  const via = (worldX: number, worldZ: number) =>
    stops.push(new Vector3(worldX - x, 0, worldZ - z).applyAxisAngle(up, -seat.rotation.y));

  if (z < 0) {
    via(x, -1.72);
    via(aisle, -1.72);
  }
  if (z <= 0) {
    if (z === 0) via(aisle, 0);
    via(aisle, 1.85);
  } else {
    via(x, 1.85);
  }
  // Use the nearer half of the double door. Stop before the handles.
  const doorX = side * Math.min(.38, Math.abs(x));
  if (Math.abs(x - doorX) > 1.4) via(doorX + side * .52, 2.26);
  via(doorX, entryZ - .36);

  const path = new CurvePath<Vector3>();
  let start = stops[0];
  for (let i = 1; i < stops.length - 1; i++) {
    const corner = stops[i], prev = stops[i - 1], next = stops[i + 1];
    const radius = Math.min(.55, prev.distanceTo(corner) * .44, next.distanceTo(corner) * .44);
    const approach = corner.clone().lerp(prev, radius / prev.distanceTo(corner));
    const exit = corner.clone().lerp(next, radius / next.distanceTo(corner));
    path.add(new LineCurve3(start, approach));
    path.add(new QuadraticBezierCurve3(approach, corner, exit));
    start = exit;
  }
  path.add(new LineCurve3(start, stops[stops.length - 1]));
  const length = path.getLength();
  const point = new Vector3(), ahead = new Vector3(), behind = new Vector3();
  const pose = { x: 0, z: 0, yaw: 0, turn: 0, distance: 0, fade: 1 };
  const durationMs = riseMs + travelMs(length);
  return {
    durationMs,
    travelMs,
    progress(elapsedMs: number) {
      if (elapsedMs <= riseMs) return Math.max(0, elapsedMs / riseMs) * walkStart;
      return MathUtils.lerp(walkStart, 1, Math.min(1, (elapsedMs - riseMs) / (durationMs - riseMs)));
    },
    sample(progress: number) {
      const walk = MathUtils.clamp((progress - walkStart) / (1 - walkStart), 0, 1);
      path.getPoint(walk, point);
      path.getPoint(Math.max(0, walk - .05 / length), behind);
      path.getPoint(Math.min(1, walk + .05 / length), ahead).sub(behind);
      pose.x = point.x;
      pose.z = point.z;
      const heading = Math.atan2(ahead.x, ahead.z);
      pose.yaw = heading * MathUtils.smoothstep(progress, .12, walkStart);
      // The glance into the aisle leads the turn. Ease it away as the feet catch up.
      pose.turn = MathUtils.clamp(heading, -1, 1) * MathUtils.smoothstep(progress, .02, .12)
        * (1 - MathUtils.smoothstep(progress, .12, walkStart));
      pose.distance = walk * length;
      pose.fade = MathUtils.smoothstep(length - pose.distance, 0, .48);
      return pose;
    },
  };
};

export type DepartureRoute = ReturnType<typeof createDepartureRoute>;
export type DeparturePose = ReturnType<DepartureRoute['sample']>;

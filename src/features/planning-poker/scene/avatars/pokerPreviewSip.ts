// Motion adapted from Kay Lousberg's KayKit Character Animations 1.1 (CC0).
// https://kaylousberg.itch.io/kaykit-character-animations
// Rig_Medium_General / Use_Item, sampled at the source frame rate (24 fps).
// Normalized world-space right-hand height, forward reach, and backward head travel
// let both seated characters use the clip with their own limb lengths and cup position.
const handHeight = [
  0, 0.01, 0.037, 0.078, 0.131, 0.194, 0.265, 0.338, 0.414, 0.49, 0.57, 0.655, 0.74,
  0.828, 0.911, 0.973, 1, 0.993, 0.974, 0.945, 0.907, 0.859, 0.804, 0.744, 0.681, 0.614,
  0.547, 0.48, 0.414, 0.35, 0.289, 0.231, 0.178, 0.13, 0.089, 0.054, 0.028, 0.01, 0,
];
const handReach = [
  0, 0.047, 0.159, 0.313, 0.489, 0.666, 0.821, 0.934, 0.988, 1, 1, 0.983, 0.951,
  0.908, 0.861, 0.822, 0.804, 0.81, 0.824, 0.844, 0.869, 0.897, 0.924, 0.949, 0.969, 0.984,
  0.993, 0.994, 0.988, 0.953, 0.88, 0.778, 0.654, 0.518, 0.379, 0.248, 0.134, 0.052, 0,
];
const headLean = [
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0.056, 0.289, 0.549, 0.738,
  0.84, 0.922, 0.978, 1, 0.978, 0.923, 0.839, 0.734, 0.611, 0.48, 0.349, 0.223, 0.114,
  0.027, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
];

export interface SipMotion {
  lift: number;
  reach: number;
  tilt: number;
}

export const sampleSipMotion = (progress: number, target: SipMotion) => {
  // Hold the rim on the lips while the glass tilts, within the original
  // 1.8 s action. The return is slightly slower than the lift.
  const t = Math.max(0, Math.min(1, progress));
  const peak = 16;
  const frame = t < .38 ? peak * t / .38
    : peak + (handHeight.length - 1 - peak) * Math.max(0, t - .58) / (1 - .58);
  const index = Math.floor(frame);
  const next = Math.min(index + 1, handHeight.length - 1);
  const weight = frame - index;
  target.lift = handHeight[index] + weight * (handHeight[next] - handHeight[index]);
  target.reach = handReach[index] + weight * (handReach[next] - handReach[index]);
  const tilt = headLean[index] + weight * (headLean[next] - headLean[index]);
  const tip = Math.max(0, 1 - Math.abs(t - .48) / .10);
  target.tilt = .56 * tilt + .44 * tip * tip * (3 - 2 * tip);
};

import { InstancedMesh, PlaneGeometry, Scene, ShaderMaterial } from 'three';
import { expect, it, onTestFinished, vi } from 'vitest';
import { avatarFlamesAge } from '../../model/pokerAvatarFlames';
import { createPokerAvatarFlames } from './pokerAvatarFlames';

const setup = () => {
  const fire = createPokerAvatarFlames();
  onTestFinished(fire.dispose);
  const plume = fire.group.children[0] as InstancedMesh<PlaneGeometry, ShaderMaterial>;
  return { fire, uniforms: plume.material.uniforms, instances: plume.instanceMatrix };
};

it('grows, burns for twelve seconds and cools down without uploading matrices on every frame', () => {
  const { fire, uniforms, instances } = setup();
  expect(fire.update(1)).toBe(false);
  fire.start();
  const initialVersion = instances.version;
  expect(uniforms.heat.value).toBe(0);
  expect(fire.update(10)).toBe(true);
  expect(uniforms.heat.value).toBe(1);
  expect(fire.update(1.5)).toBe(true);
  expect(uniforms.heat.value).toBeGreaterThan(0);
  expect(uniforms.heat.value).toBeLessThan(1);
  expect(instances.version).toBe(initialVersion);
  expect(fire.update(.5)).toBe(false);
  expect(fire.group.visible).toBe(false);
});

it('uses remaining server time, including the delay between receipt and mounting the scene', () => {
  const { fire, uniforms } = setup();
  const visit = { id: 1, playerId: 2, elapsedMs: 9250, receivedAt: 850 };
  fire.start(avatarFlamesAge(visit, 1600) / 1000);
  expect(uniforms.phase.value).toBe(10);
  expect(fire.update(2)).toBe(false);
  fire.start(avatarFlamesAge(visit, 4000) / 1000);
  expect(fire.group.visible).toBe(false);
});

it('holds a single lit pose in reduced motion and still expires on time', () => {
  const { fire, uniforms } = setup();
  fire.start();
  fire.update(0, false);
  const phase = uniforms.phase.value;
  expect(fire.update(11, false)).toBe(true);
  expect(uniforms.phase.value).toBe(phase);
  expect(uniforms.heat.value).toBe(1);
  expect(fire.update(1, false)).toBe(false);
});

it('detaches from the player and frees the shared noise texture on teardown', () => {
  const fire = createPokerAvatarFlames();
  new Scene().add(fire.group);
  const plume = fire.group.children[0] as InstancedMesh<PlaneGeometry, ShaderMaterial>;
  const release = vi.spyOn(plume.material.uniforms.field.value, 'dispose');
  fire.dispose();
  expect(fire.group.parent).toBeNull();
  expect(release).toHaveBeenCalledOnce();
});

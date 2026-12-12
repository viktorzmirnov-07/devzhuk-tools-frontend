import { CanvasTexture, Mesh, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import { invitationCode } from '../../model/pokerCabinet';

export const makeInvitation = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f6e5bb';
  ctx.fillRect(0, 0, 512, 288);
  ctx.strokeStyle = '#997240';
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, 488, 264);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#743428';
  ctx.font = 'bold 29px Georgia';
  ctx.fillText('♦    A D M I T   O N E    ♦', 256, 68);
  ctx.fillStyle = '#2c1f1b';
  ctx.font = 'bold 115px Georgia';
  ctx.fillText(invitationCode, 256, 198);
  ctx.font = 'italic 29px Georgia';
  ctx.fillText('Members only', 256, 246);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const note = new Mesh(new PlaneGeometry(.36, .2025), new MeshStandardMaterial({ map, roughness: .92 }));
  note.receiveShadow = true;
  // Lean the paper against the backrest so it stays readable from a seated camera.
  note.position.set(.49, .564, .328);
  note.rotation.x = -.49;
  return note;
};

import { MeshStandardMaterial } from 'three';
import { sculptSantaHat } from './pokerSantaHat';
import { Sculpture, type Point } from '../avatars/pokerPreviewAccessories';
import { contactShade, crimson, gold, ivory, spruce, Trimmings } from './pokerTrimmings';
import type { ChristmasClock } from './pokerChristmas';

export const makeSantaHat = () => {
  const hat = new Sculpture();
  sculptSantaHat(hat);
  const mesh = hat.finish(new MeshStandardMaterial({ vertexColors: true, roughness: .91 }));
  mesh.name = 'Dealer Santa hat';
  return mesh;
};

const sweet = (trim: Trimmings, [x,y,z]: Point, colour: string, angle: number) => {
  trim.oval([x,y,z], [.023,.015,.016], colour, [0, angle, 0]);
  for (const side of [-1, 1]) {
    const dx = .032 * side;
    trim.box([x + Math.cos(angle) * dx, y, z - Math.sin(angle) * dx], [.023,.012,.025],
      colour, [.55,angle,.12 * side]);
  }
  trim.box([x,y,z], [.012,.029,.031], gold, [0,angle,0]);
};

export const makeCandyJar = (clock: ChristmasClock) => {
  const trim = new Trimmings();
  // Fluted red crock with a turned gilt foot and a double cream rim.
  trim.profile([[.041,0],[.052,.005],[.062,.064],[.06,.087],[.068,.10],[.066,.116],[.058,.116],[.051,.048],[0,.048]],
    crimson, [0,0,0], [1,1,1]);
  for (const y of [.013, .089, .111]) {
    const r = y < .02 ? .055 : y < .1 ? .063 : .069;
    trim.profile([[r,y-.004],[r,y+.004]], y === .089 ? ivory : gold, [0,0,0], [1,1,1]);
  }
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5;
    trim.box([.06 * Math.sin(a), .057, .06 * Math.cos(a)], [.018,.018,.004], ivory, [0,a,.785]);
  }
  trim.cane([-.026,.054,.001], .234, [0, Math.PI, .29]);
  trim.cane([.026,.067,-.009], .209, [-.10, .18, -.33]);
  trim.cane([.002,.070,.017], .17, [.14, -.32, -.04], spruce);
  for (let i = 0; i < 10; i++) {
    trim.bead([Math.sin(i * 2.4) * .042, .1 + i * .002, Math.cos(i * 2.4) * .042], .019, [gold,crimson,spruce][i % 3]);
  }
  sweet(trim, [-.102,.016,.016], crimson, -.84);
  sweet(trim, [.064,.016,.088], spruce, .36);
  sweet(trim, [-.024,.016,.106], '#ec4229', -.16);
  const jar = trim.assemble('Peppermint canes and wrapped sweets', clock, .31);
  jar.children[0].castShadow = true;
  jar.add(contactShade([[0,0,.107,.097], [-.102,.016,.046,.04], [.064,.088,.051,.024], [-.024,.106,.048,.027]]));
  return jar;
};

export const christmasCardBack = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 160; canvas.height = 224;
  const c = canvas.getContext('2d')!;
  c.fillStyle = ivory;
  c.fillRect(0, 0, 160, 224);
  c.fillStyle = '#ab1027'; c.fillRect(6, 6, 148, 212);
  c.strokeStyle = '#ffd381'; c.lineWidth = 3;
  c.strokeRect(12, 12, 136, 200);
  c.translate(80, 112);
  c.fillStyle = '#064936';
  c.beginPath(); c.moveTo(0,-90); c.lineTo(62,0); c.lineTo(0,90); c.lineTo(-62,0); c.closePath(); c.fill(); c.stroke();
  c.lineWidth = 6; c.strokeStyle = ivory;
  for (let i = 0; i < 6; i++) {
    c.rotate(Math.PI / 3);
    c.beginPath(); c.moveTo(0,0); c.lineTo(0,-45); c.moveTo(-12,-35); c.lineTo(0,-24); c.lineTo(12,-35); c.stroke();
  }
  return canvas;
};

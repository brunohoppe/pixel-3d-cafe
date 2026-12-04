import * as THREE from 'three';
import { box, tmat, solidBox, uniqueMat } from './util.js';
import { CROPS } from './core/kitchen.js';
import { makeSprite, pixelSnapOffset, CAM } from './sprites.js';
import { CONFIG } from './config.js';

export const GROW_TIME = 28; // segundos (metade se regado)
const CENTERS = [
  [9.3, -8.6], [12, -8.6], [14.7, -8.6],
  [9.3, -4.5], [12, -4.5], [14.7, -4.5],
];
const STATES = ['empty', 'growing', 'ready'];
const SOIL = new THREE.Color(0xffffff);
const SOIL_WET = new THREE.Color(0x8c7a78);

// Quadros de coffee_plant.png: 0 broto, 1 pequeno, 2 médio, 3 grande, 4 com frutos, 5 semente
function stageFrame(p) {
  if (p.state === 'ready') return 4;
  if (p.g < 0.04) return 5;
  if (p.g < 0.3) return 0;
  if (p.g < 0.6) return 1;
  if (p.g < 0.85) return 2;
  return 3;
}

export class Garden {
  constructor(scene) {
    this.plots = CENTERS.map(([x, z], i) => this.makePlot(scene, x, z, i));
  }

  makePlot(scene, x, z, i) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    scene.add(g);
    const soilMat = tmat('soil', { unique: true });
    box(g, 2.2, 0.22, 2.2, soilMat, 0, 0, 0);
    const board = tmat('fence');
    box(g, 2.44, 0.3, 0.12, board, 0, 0, 1.16);
    box(g, 2.44, 0.3, 0.12, board, 0, 0, -1.16);
    box(g, 0.12, 0.3, 2.2, board, 1.16, 0, 0);
    box(g, 0.12, 0.3, 2.2, board, -1.16, 0, 0);
    solidBox(x, z, 2.4, 2.4);

    // Um material por canteiro (todas as 4 mudas mostram o mesmo estágio)
    const spr = makeSprite('coffee_plant', 16, 16, 6, 1);
    const plants = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([px, pz]) => {
      const m = new THREE.Mesh(spr.mesh.geometry, spr.material);
      m.rotation.y = spr.mesh.rotation.y;
      const wp = new THREE.Vector3(x + px, 0.22, z + pz);
      m.position.copy(wp.add(pixelSnapOffset(wp, new THREE.Vector3()))).sub(g.position);
      m.userData.base = m.position.clone();
      m.visible = false;
      g.add(m);
      return m;
    });
    // Legumes maduros (tomate, alface, milho): um bloquinho colorido em cada muda
    const produceMat = uniqueMat(0xffffff);
    const produce = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([px, pz]) => {
      const m = box(g, 0.26, 0.24, 0.26, produceMat, px + 0.12, 0.22, pz + 0.12);
      m.visible = false;
      return m;
    });
    return {
      i, x, z, group: g, soilMat, plants, spr, produce, produceMat,
      pos: new THREE.Vector3(x, 0, z),
      state: 'empty', g: 0, watered: false, wet: 0, crop: 0,
    };
  }

  plant(p, crop = 0) {
    p.state = 'growing';
    p.crop = crop;
    p.g = 0;
    p.watered = false;
  }

  water(p) {
    p.watered = true;
  }

  harvest(p) {
    p.state = 'empty';
    p.g = 0;
    p.watered = false;
  }

  // Lógica (só quem simula)
  tick(dt) {
    for (const p of this.plots) {
      if (p.state !== 'growing') continue;
      p.g += dt / (GROW_TIME / (p.watered ? 2 : 1));
      if (p.g >= 1) {
        p.g = 1;
        p.state = 'ready';
      }
    }
  }

  // Visual (todos)
  render(time) {
    for (const p of this.plots) {
      // Solo molhado escurece em degraus (sem gradiente)
      p.wet = p.watered ? 1 : 0;
      p.soilMat.color.copy(SOIL).lerp(SOIL_WET, p.wet);

      const show = p.state !== 'empty';
      const crop = CROPS[p.crop] || CROPS[0];
      const veg = p.state === 'ready' && crop.id !== 'coffee';
      // Frutos vermelhos (quadro 4) só no café; os legumes aparecem como bloquinhos
      p.spr.setFrame(veg ? 3 : stageFrame(p), 0);
      if (veg) p.produceMat.color.setHex(crop.color);
      p.produce.forEach((m) => (m.visible = veg));
      p.plants.forEach((m, k) => {
        m.visible = show;
        // Vento opcional: alterna 1 pixel inteiro, nunca sub-pixel
        m.position.copy(m.userData.base);
        if (CONFIG.plantWind && Math.sin(time * 1.5 + k + p.i) > 0.7) m.position.addScaledVector(CAM.right, CONFIG.texel);
      });
    }
  }

  toNet() {
    return this.plots.map((p) => [STATES.indexOf(p.state), Math.round(p.g * 1000) / 1000, p.watered ? 1 : 0, p.crop]);
  }

  fromNet(arr) {
    arr.forEach(([st, g, w, crop], i) => {
      const p = this.plots[i];
      p.state = STATES[st];
      p.g = g;
      p.watered = !!w;
      p.crop = crop || 0;
    });
  }
}

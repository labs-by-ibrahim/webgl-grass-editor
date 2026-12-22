import { Geometry } from "ogl";
import { MEADOW_CONFIG } from "@/js/config/garden-config.js";

const SPECIES_PETAL_RGB = Object.freeze({
  0: [0.99, 0.98, 0.95],
  1: [0.97, 0.69, 0.78],
  2: [0.98, 0.74, 0.16],
  3: [0.76, 0.60, 0.96],
  4: [0.89, 0.16, 0.12],
  5: [0.46, 0.74, 0.98],
});

const GRASS_CLIPPING_RGB = [0.62, 0.80, 0.30];

export function createPetalPool(gl) {
  const maxPetals = MEADOW_CONFIG.maxPetals;

  const quadPos = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  const quadIdx = new Uint16Array([0, 1, 2, 2, 1, 3]);

  const originData = new Float32Array(maxPetals * 2);
  const motionData = new Float32Array(maxPetals * 4);
  const colorData = new Float32Array(maxPetals * 4);
  const timingData = new Float32Array(maxPetals * 2);

  const geometry = new Geometry(gl, {
    position: { size: 2, data: quadPos },
    index: { data: quadIdx },
    aOrigin: { instanced: 1, size: 2, data: originData, usage: gl.DYNAMIC_DRAW },
    aMotion: { instanced: 1, size: 4, data: motionData, usage: gl.DYNAMIC_DRAW },
    aColor: { instanced: 1, size: 4, data: colorData, usage: gl.DYNAMIC_DRAW },
    aTiming: { instanced: 1, size: 2, data: timingData, usage: gl.DYNAMIC_DRAW },
  });
  geometry.setInstancedCount(maxPetals);

  let cursor = 0;
  let dirty = false;

  function emitParticle({ x, y, rgb, isGrass, now }) {
    const idx = cursor;
    cursor = (cursor + 1) % maxPetals;

    const angle = Math.random() * Math.PI * 2;
    const speed = isGrass ? 0.04 + Math.random() * 0.07 : 0.03 + Math.random() * 0.065;

    originData[idx * 2] = x;
    originData[idx * 2 + 1] = y;

    motionData[idx * 4] = Math.cos(angle) * speed + 0.025;
    motionData[idx * 4 + 1] = Math.sin(angle) * speed + 0.012;
    motionData[idx * 4 + 2] = isGrass
      ? 0.0055 + Math.random() * 0.004
      : 0.0065 + Math.random() * 0.005;
    motionData[idx * 4 + 3] = (Math.random() - 0.5) * 9.0;

    colorData[idx * 4] = rgb[0];
    colorData[idx * 4 + 1] = rgb[1];
    colorData[idx * 4 + 2] = rgb[2];
    colorData[idx * 4 + 3] = isGrass ? 1.0 : 0.0;

    timingData[idx * 2] = now;
    timingData[idx * 2 + 1] = isGrass
      ? 0.55 + Math.random() * 0.35
      : 1.45 + Math.random() * 1.15;

    dirty = true;
  }

  function spawnGrassClippings(x, y, now, count = 4) {
    for (let i = 0; i < count; i += 1) {
      const tint = 0.85 + Math.random() * 0.3;
      emitParticle({
        x,
        y,
        rgb: [
          GRASS_CLIPPING_RGB[0] * tint,
          GRASS_CLIPPING_RGB[1] * tint,
          GRASS_CLIPPING_RGB[2] * tint,
        ],
        isGrass: true,
        now,
      });
    }
  }

  function spawnPetalBurst(x, y, speciesId, now, count = 3) {
    const rgb = SPECIES_PETAL_RGB[speciesId] || SPECIES_PETAL_RGB[0];
    for (let i = 0; i < count; i += 1) {
      emitParticle({ x, y, rgb, isGrass: false, now });
    }
  }

  function uploadIfDirty() {
    if (!dirty) {
      return;
    }
    geometry.attributes.aOrigin.needsUpdate = true;
    geometry.attributes.aMotion.needsUpdate = true;
    geometry.attributes.aColor.needsUpdate = true;
    geometry.attributes.aTiming.needsUpdate = true;
    dirty = false;
  }

  return {
    geometry,
    spawnGrassClippings,
    spawnPetalBurst,
    uploadIfDirty,
  };
}

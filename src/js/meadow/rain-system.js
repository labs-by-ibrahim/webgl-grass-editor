import { Geometry } from "ogl";
import { MEADOW_CONFIG } from "@/js/config/garden-config.js";
import { clamp, lerp } from "@/js/utils/math.js";

export const RAIN_IMPACT_SLOTS = 8;

const DEFAULT_DROP_COUNT = 150;
const SHOWER_DURATION = 5.4;
const REGROW_RATE = 0.28;
const IMPACT_DURATION = 0.42;

function createRaindrop(rng, index, count) {
  return {
    targetX: 0.03 + rng() * 0.94,
    targetY: 0.03 + rng() * 0.94,
    phase: index / count + rng() * 0.15,
    speed: 1.05 + rng() * 0.55,
    length: 0.042 + rng() * 0.032,
    width: 0.0020 + rng() * 0.0012,
    seed: rng(),
    hasImpacted: false,
  };
}

export function createRainSimulation(
  { dropCount = DEFAULT_DROP_COUNT } = {},
  rng = Math.random
) {
  const drops = [];
  for (let i = 0; i < dropCount; i += 1) {
    drops.push(createRaindrop(rng, i, dropCount));
  }

  // OGL requires a plain JS Array (not Float32Array) for vec4[] array uniforms.
  const impacts = new Array(RAIN_IMPACT_SLOTS * 4).fill(0);
  for (let i = 0; i < RAIN_IMPACT_SLOTS; i += 1) {
    impacts[i * 4 + 2] = -10;
  }
  let impactCursor = 0;

  let isRaining = false;
  let showerRemaining = 0;
  let intensity = 0;
  let wetness = 0;
  let cutScale = 1;
  let petalCooldown = 0;

  function recordImpact(x, y, elapsedTime) {
    const slot = impactCursor;
    impactCursor = (impactCursor + 1) % RAIN_IMPACT_SLOTS;
    impacts[slot * 4] = x;
    impacts[slot * 4 + 1] = y;
    impacts[slot * 4 + 2] = elapsedTime;
    impacts[slot * 4 + 3] = 0.65 + rng() * 0.35;
  }

  function triggerShower(duration = SHOWER_DURATION) {
    isRaining = true;
    showerRemaining = duration;
    petalCooldown = 0.12;
  }

  function stopShower() {
    isRaining = false;
    showerRemaining = 0;
  }

  function resetCutScale() {
    cutScale = 1;
  }

  function update(dt, elapsedTime, { hasCutGrass = false } = {}) {
    const safeDt = clamp(0, 0.05, dt);
    if (safeDt <= 0) {
      return {
        isRaining,
        intensity,
        wetness,
        cutScale,
        didFinishRegrowth: false,
        shouldScatterPetal: false,
      };
    }

    if (isRaining) {
      showerRemaining -= safeDt;
      if (showerRemaining <= 0) {
        isRaining = false;
        showerRemaining = 0;
      }
    }

    const targetIntensity = isRaining ? 1 : 0;
    const rampRate = isRaining ? 2.8 : 1.45;
    intensity = lerp(intensity, targetIntensity, 1 - Math.exp(-safeDt * rampRate));
    if (!isRaining && intensity < 0.004) {
      intensity = 0;
    }

    const wetTarget = intensity > 0.08 ? clamp(0, 0.88, intensity * 0.92) : 0;
    const wetRate = wetTarget > wetness ? 1.15 : 0.24;
    wetness = lerp(wetness, wetTarget, 1 - Math.exp(-safeDt * wetRate));
    if (wetTarget === 0 && wetness < 0.004) {
      wetness = 0;
    }

    let didFinishRegrowth = false;
    if (hasCutGrass && intensity > 0.18) {
      cutScale = Math.max(0, cutScale - safeDt * REGROW_RATE * intensity);
      if (cutScale <= 0.005) {
        cutScale = 0;
        didFinishRegrowth = true;
      }
    } else if (!hasCutGrass) {
      cutScale = 1;
    }

    let shouldScatterPetal = false;
    if (intensity > 0.22) {
      petalCooldown -= safeDt;
      if (petalCooldown <= 0) {
        shouldScatterPetal = true;
        petalCooldown = 0.14 + rng() * 0.16;
      }
    }

    if (intensity > 0.005) {
      for (let i = 0; i < drops.length; i += 1) {
        const drop = drops[i];
        drop.phase += safeDt * drop.speed;

        if (!drop.hasImpacted && drop.phase >= 0.78) {
          drop.hasImpacted = true;
          if (rng() < 0.32 * intensity) {
            recordImpact(drop.targetX, drop.targetY, elapsedTime);
          }
        }

        if (drop.phase >= 1) {
          drop.phase -= 1;
          drop.hasImpacted = false;
          drop.targetX = 0.03 + rng() * 0.94;
          drop.targetY = 0.03 + rng() * 0.94;
          drop.speed = 1.05 + rng() * 0.55;
        }
      }
    }

    return {
      isRaining,
      intensity,
      wetness,
      cutScale,
      didFinishRegrowth,
      shouldScatterPetal,
    };
  }

  function getState() {
    return {
      isRaining,
      intensity,
      wetness,
      cutScale,
      impactDuration: IMPACT_DURATION,
    };
  }

  return {
    drops,
    impacts,
    triggerShower,
    stopShower,
    resetCutScale,
    update,
    getState,
  };
}

export function createRainPool(gl, options = {}, rng = Math.random) {
  const sim = createRainSimulation(options, rng);
  const count = sim.drops.length;

  const quadPos = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  const quadIdx = new Uint16Array([0, 1, 2, 2, 1, 3]);

  const targetData = new Float32Array(count * 2);
  const dropData = new Float32Array(count * 4);

  const geometry = new Geometry(gl, {
    position: { size: 2, data: quadPos },
    index: { data: quadIdx },
    aTarget: { instanced: 1, size: 2, data: targetData, usage: gl.DYNAMIC_DRAW },
    aDrop: { instanced: 1, size: 4, data: dropData, usage: gl.DYNAMIC_DRAW },
  });
  geometry.setInstancedCount(0);

  function syncGpuBuffers(intensity) {
    if (intensity <= 0.005) {
      geometry.setInstancedCount(0);
      return;
    }

    const activeCount = Math.max(1, Math.round(count * clamp(0.15, 1, intensity)));
    for (let i = 0; i < activeCount; i += 1) {
      const drop = sim.drops[i];
      targetData[i * 2] = drop.targetX;
      targetData[i * 2 + 1] = drop.targetY;
      dropData[i * 4] = drop.phase;
      dropData[i * 4 + 1] = drop.length;
      dropData[i * 4 + 2] = drop.width;
      dropData[i * 4 + 3] = drop.seed;
    }

    geometry.attributes.aTarget.needsUpdate = true;
    geometry.attributes.aDrop.needsUpdate = true;
    geometry.setInstancedCount(activeCount);
  }

  function update(dt, elapsedTime, context) {
    const step = sim.update(dt, elapsedTime, context);
    syncGpuBuffers(step.intensity);
    return step;
  }

  return {
    geometry,
    impacts: sim.impacts,
    triggerShower: sim.triggerShower,
    stopShower: sim.stopShower,
    resetCutScale: sim.resetCutScale,
    getState: sim.getState,
    update,
  };
}

import { Geometry } from "ogl";
import {
  MEADOW_CONFIG,
  TOOLS,
  resolveSpeciesId,
} from "@/js/config/garden-config.js";

function createDeterministicRng(seed) {
  let state = (seed * 2654435761) >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function createStrokeEmitter(stroke, initialBirthTime) {
  // Constant seed per stroke guarantees already-placed flowers never shift while drawing.
  const rng = createDeterministicRng(stroke.id * 97 + 13);
  const spacing = MEADOW_CONFIG.flowerBrushSpacing;

  const entry = {
    processedPoints: 0,
    carry: spacing,
    rng,
    items: [],
  };

  function emitCluster(cx, cy, count, birthTime, spreadScale = 1) {
    for (let k = 0; k < count; k += 1) {
      const angle = entry.rng() * Math.PI * 2;
      const spread = (0.002 + entry.rng() * 0.015) * spreadScale * (k === 0 ? 0.3 : 1);
      const x = cx + (Math.cos(angle) * spread) / MEADOW_CONFIG.aspect;
      const y = cy + Math.sin(angle) * spread;
      const seed = entry.rng();
      const speciesId = resolveSpeciesId(stroke.species, seed);
      const baseRadius = speciesId === 5 ? 0.024 : 0.021;

      entry.items.push({
        x,
        y,
        speciesId,
        radius: baseRadius * (0.78 + entry.rng() * 0.36),
        rotation: entry.rng() * Math.PI * 2,
        seed,
        birthTime: birthTime + k * 0.032,
      });
    }
  }

  function advance(points, now) {
    if (points.length === 0 || entry.processedPoints >= points.length) {
      return false;
    }

    if (entry.processedPoints === 0) {
      const first = points[0];
      emitCluster(first.x, first.y, 3, initialBirthTime, 0.85);
      entry.processedPoints = 1;
      entry.carry = 0;
    }

    let stepIndex = 0;
    for (let i = entry.processedPoints; i < points.length; i += 1) {
      const prev = points[i - 1];
      const next = points[i];
      const segLen = Math.hypot(
        (next.x - prev.x) * MEADOW_CONFIG.aspect,
        next.y - prev.y
      );

      let traveled = spacing - entry.carry;
      while (traveled <= segLen && segLen > 0.0001) {
        const ratio = traveled / segLen;
        const px = prev.x + (next.x - prev.x) * ratio;
        const py = prev.y + (next.y - prev.y) * ratio;
        emitCluster(
          px,
          py,
          MEADOW_CONFIG.flowerClusterSize,
          now + stepIndex * 0.016,
          1
        );
        stepIndex += 1;
        traveled += spacing;
      }

      entry.carry = segLen - (traveled - spacing);
    }

    entry.processedPoints = points.length;
    return true;
  }

  advance(stroke.points, initialBirthTime);
  return { entry, advance };
}

export function createFlowerPool(gl) {
  const maxFlowers = MEADOW_CONFIG.maxFlowers;

  const quadPos = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  const quadIdx = new Uint16Array([0, 1, 2, 2, 1, 3]);

  const posData = new Float32Array(maxFlowers * 2);
  const metaData = new Float32Array(maxFlowers * 4);
  const birthData = new Float32Array(maxFlowers);

  const geometry = new Geometry(gl, {
    position: { size: 2, data: quadPos },
    index: { data: quadIdx },
    aPos: { instanced: 1, size: 2, data: posData, usage: gl.DYNAMIC_DRAW },
    aMeta: { instanced: 1, size: 4, data: metaData, usage: gl.DYNAMIC_DRAW },
    aBirthTime: { instanced: 1, size: 1, data: birthData, usage: gl.DYNAMIC_DRAW },
  });
  geometry.setInstancedCount(0);

  let textFlowers = [];
  const strokeEmitters = new Map();
  let activeFlowers = [];

  function flushToGpu() {
    const combined = [...textFlowers];
    for (const { entry } of strokeEmitters.values()) {
      for (let i = 0; i < entry.items.length; i += 1) {
        combined.push(entry.items[i]);
      }
    }

    const count = Math.min(combined.length, maxFlowers);
    activeFlowers = combined.slice(0, count);

    for (let i = 0; i < count; i += 1) {
      const item = activeFlowers[i];
      posData[i * 2] = item.x;
      posData[i * 2 + 1] = item.y;
      metaData[i * 4] = item.speciesId;
      metaData[i * 4 + 1] = item.radius;
      metaData[i * 4 + 2] = item.rotation;
      metaData[i * 4 + 3] = item.seed;
      birthData[i] = item.birthTime;
    }

    geometry.attributes.aPos.needsUpdate = true;
    geometry.attributes.aMeta.needsUpdate = true;
    geometry.attributes.aBirthTime.needsUpdate = true;
    geometry.setInstancedCount(count);
  }

  function setTextFlowers(sampledPoints, speciesKey, now, sweepDuration = 0.24) {
    textFlowers = sampledPoints.map((pt) => {
      const speciesId = resolveSpeciesId(speciesKey, pt.seed);
      const speciesBoost = speciesId === 5 ? 1.12 : 1.0;
      return {
        x: pt.x,
        y: pt.y,
        speciesId,
        radius: pt.radius * speciesBoost,
        rotation: pt.seed * Math.PI * 2,
        seed: pt.seed,
        birthTime: now + pt.x * sweepDuration + pt.seed * 0.05,
      };
    });
    flushToGpu();
    return textFlowers;
  }

  function clearTextFlowers() {
    const previous = textFlowers;
    textFlowers = [];
    flushToGpu();
    return previous;
  }

  function syncStrokeFlowers(strokes, now) {
    const activeIds = new Set();
    let changed = false;

    for (const stroke of strokes) {
      if (stroke.type !== TOOLS.FLOWERS) {
        continue;
      }
      activeIds.add(stroke.id);

      const existing = strokeEmitters.get(stroke.id);
      if (!existing) {
        strokeEmitters.set(stroke.id, createStrokeEmitter(stroke, now));
        changed = true;
      } else if (existing.advance(stroke.points, now)) {
        changed = true;
      }
    }

    const removed = [];
    for (const [id, { entry }] of strokeEmitters.entries()) {
      if (!activeIds.has(id)) {
        removed.push(...entry.items);
        strokeEmitters.delete(id);
        changed = true;
      }
    }

    if (changed) {
      flushToGpu();
    }
    return removed;
  }

  function findNearbyFlower(uvX, uvY) {
    const thresholdSq = 0.045 * 0.045;
    for (let i = activeFlowers.length - 1; i >= 0; i -= 1) {
      const item = activeFlowers[i];
      const dx = (item.x - uvX) * MEADOW_CONFIG.aspect;
      const dy = item.y - uvY;
      if (dx * dx + dy * dy < thresholdSq) {
        return item;
      }
    }
    return null;
  }

  function getActiveFlowers() {
    return activeFlowers;
  }

  return {
    geometry,
    setTextFlowers,
    clearTextFlowers,
    syncStrokeFlowers,
    findNearbyFlower,
    getActiveFlowers,
  };
}

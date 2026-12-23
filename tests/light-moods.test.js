import { describe, expect, test } from "bun:test";
import {
  DEFAULT_LIGHT_MOOD,
  LIGHT_MOODS,
  createMoodBlender,
} from "@/js/config/light-moods.js";
import { createFireflySwarm } from "@/js/meadow/firefly-system.js";
import { createGardenState } from "@/js/state/garden-state.js";
import {
  decodeGardenFromHash,
  encodeGardenToHash,
} from "@/js/state/share-codec.js";

function createTestRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

describe("createMoodBlender", () => {
  test("defines all 4 time-of-day moods and smoothly transitions between them", () => {
    expect(LIGHT_MOODS.map((m) => m.key)).toEqual([
      "morning",
      "noon",
      "golden",
      "twilight",
    ]);

    const blender = createMoodBlender(DEFAULT_LIGHT_MOOD);
    expect(blender.getValues().butterflyAlpha).toBe(1);
    expect(blender.getValues().fireflyIntensity).toBe(0);

    blender.setTargetMood("twilight");
    for (let i = 0; i < 180; i += 1) {
      blender.update(1 / 60);
    }

    const twilight = blender.getValues();
    expect(twilight.butterflyAlpha).toBeLessThan(0.05);
    expect(twilight.fireflyIntensity).toBeGreaterThan(0.95);

    blender.setTargetMood("morning");
    for (let i = 0; i < 180; i += 1) {
      blender.update(1 / 60);
    }
    expect(blender.getValues().dewStrength).toBeGreaterThan(0.85);
    expect(blender.getValues().butterflyAlpha).toBeGreaterThan(0.95);
  });
});

describe("createFireflySwarm", () => {
  test("drifts smoothly within meadow bounds with independent pulsing glow", () => {
    const swarm = createFireflySwarm(16, createTestRng(404));
    const minGlow = new Array(16).fill(Infinity);
    const maxGlow = new Array(16).fill(0);

    for (let frame = 0; frame < 360; frame += 1) {
      swarm.update(1 / 60, { pointerActive: 0 });
      swarm.agents.forEach((agent, idx) => {
        expect(agent.x).toBeGreaterThanOrEqual(0.05);
        expect(agent.x).toBeLessThanOrEqual(0.95);
        expect(agent.y).toBeGreaterThanOrEqual(0.05);
        expect(agent.y).toBeLessThanOrEqual(0.95);
        minGlow[idx] = Math.min(minGlow[idx], agent.glow);
        maxGlow[idx] = Math.max(maxGlow[idx], agent.glow);
      });
    }

    const pulsingCount = maxGlow.filter((max, i) => max - minGlow[i] > 0.35).length;
    expect(pulsingCount).toBeGreaterThan(10);
  });
});

describe("light mood state and share persistence", () => {
  test("stores mood in gardenState and round-trips through share-codec", () => {
    const store = createGardenState();
    expect(store.getSnapshot().lightMood).toBe("noon");

    store.setLightMood("golden");
    expect(store.getSnapshot().lightMood).toBe("golden");

    const hash = encodeGardenToHash(store.getSnapshot());
    const decoded = decodeGardenFromHash(hash);
    expect(decoded.lightMood).toBe("golden");
  });
});

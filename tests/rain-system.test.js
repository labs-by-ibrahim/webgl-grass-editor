import { describe, expect, test } from "bun:test";
import {
  RAIN_IMPACT_SLOTS,
  createRainSimulation,
} from "@/js/meadow/rain-system.js";

function createTestRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

describe("createRainSimulation", () => {
  test("ramps rain intensity and wetness on trigger, records impacts, and tapers off cleanly", () => {
    const sim = createRainSimulation({ dropCount: 60 }, createTestRng(512));
    const dt = 1 / 60;
    let elapsed = 0;

    expect(Array.isArray(sim.impacts)).toBe(true);
    expect(sim.impacts).toHaveLength(RAIN_IMPACT_SLOTS * 4);
    expect(sim.getState().isRaining).toBe(false);

    sim.triggerShower(1.5);
    let peakIntensity = 0;
    let peakWetness = 0;
    let petalEvents = 0;

    for (let frame = 0; frame < 480; frame += 1) {
      elapsed += dt;
      const step = sim.update(dt, elapsed, { hasCutGrass: false });
      peakIntensity = Math.max(peakIntensity, step.intensity);
      peakWetness = Math.max(peakWetness, step.wetness);
      if (step.shouldScatterPetal) {
        petalEvents += 1;
      }
    }

    expect(peakIntensity).toBeGreaterThan(0.9);
    expect(peakWetness).toBeGreaterThan(0.5);
    expect(petalEvents).toBeGreaterThan(3);
    expect(sim.getState().isRaining).toBe(false);
    expect(sim.getState().intensity).toBeLessThan(0.05);

    const activeImpactTimestamps = [];
    for (let i = 0; i < RAIN_IMPACT_SLOTS; i += 1) {
      if (sim.impacts[i * 4 + 2] > 0) {
        activeImpactTimestamps.push(sim.impacts[i * 4 + 2]);
      }
    }
    expect(activeImpactTimestamps.length).toBeGreaterThan(0);
  });

  test("gradually regrows cut grass from 1 down to 0 and signals completion", () => {
    const sim = createRainSimulation({ dropCount: 40 }, createTestRng(77));
    const dt = 1 / 60;
    let elapsed = 0;
    let finishedRegrowth = false;
    let sawIntermediateScale = false;

    sim.triggerShower(6.0);
    for (let frame = 0; frame < 360; frame += 1) {
      elapsed += dt;
      const step = sim.update(dt, elapsed, { hasCutGrass: !finishedRegrowth });
      if (step.cutScale > 0.1 && step.cutScale < 0.9) {
        sawIntermediateScale = true;
      }
      if (step.didFinishRegrowth) {
        finishedRegrowth = true;
      }
    }

    expect(sawIntermediateScale).toBe(true);
    expect(finishedRegrowth).toBe(true);
  });
});

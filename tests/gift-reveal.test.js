import { describe, expect, test } from "bun:test";
import { TOOLS } from "@/js/config/garden-config.js";
import {
  REVEAL_TIMING,
  buildGiftRevealTimeline,
  createGiftRevealPlayer,
} from "@/js/meadow/gift-reveal.js";
import { createGardenState } from "@/js/state/garden-state.js";

function createFakeClock() {
  let nextId = 1;
  const pending = new Map();

  function schedule(fn, delayMs) {
    const id = nextId++;
    pending.set(id, { fn, delayMs });
    return id;
  }

  function cancelSchedule(id) {
    pending.delete(id);
  }

  function stepNext() {
    const first = pending.entries().next();
    if (first.done) {
      return false;
    }
    const [id, entry] = first.value;
    pending.delete(id);
    entry.fn();
    return true;
  }

  function flushAll(maxSteps = 500) {
    let count = 0;
    while (pending.size > 0 && count < maxSteps) {
      stepNext();
      count += 1;
    }
    return count;
  }

  return {
    schedule,
    cancelSchedule,
    stepNext,
    flushAll,
    pendingCount: () => pending.size,
  };
}

function createSceneSpy() {
  return {
    revealProgressHistory: [],
    bloomSweepHistory: [],
    snappedMoods: [],
    carveParticles: 0,
    drawParticles: [],
    setTextRevealProgress(progress) {
      this.revealProgressHistory.push(progress);
    },
    setTextBloomSweep(seconds) {
      this.bloomSweepHistory.push(seconds);
    },
    snapLightMood(mood) {
      this.snappedMoods.push(mood);
    },
    emitWordCarveParticles() {
      this.carveParticles += 1;
    },
    emitDrawParticles(u, v, stroke) {
      this.drawParticles.push({ u, v, type: stroke.type, species: stroke.species });
    },
  };
}

describe("buildGiftRevealTimeline", () => {
  test("builds untouched pause, cut-word sweep, stroke playback, and complete steps", () => {
    const timeline = buildGiftRevealTimeline({
      text: "hello",
      textStyle: TOOLS.CUT,
      textSpecies: "white",
      lightMood: "golden-hour",
      strokes: [
        {
          type: TOOLS.FLOWERS,
          species: "crimson",
          points: [
            { x: 0.2, y: 0.3 },
            { x: 0.35, y: 0.4 },
            { x: 0.5, y: 0.5 },
          ],
        },
      ],
    });

    expect(timeline[0]).toEqual({
      type: "prepare",
      delayMs: 0,
      lightMood: "golden-hour",
    });
    expect(timeline[1].type).toBe("cut-word-start");
    expect(timeline[1].delayMs).toBe(REVEAL_TIMING.initialPauseMs);

    const progressSteps = timeline.filter((s) => s.type === "cut-word-progress");
    expect(progressSteps).toHaveLength(REVEAL_TIMING.cutWordSteps);
    expect(progressSteps[progressSteps.length - 1].progress).toBe(1);

    const strokeTypes = timeline
      .filter((s) => s.type.startsWith("stroke-"))
      .map((s) => s.type);
    expect(strokeTypes).toEqual([
      "stroke-start",
      "stroke-point",
      "stroke-point",
      "stroke-end",
    ]);

    expect(timeline[timeline.length - 1].type).toBe("complete");
  });

  test("compresses point interval so large drawings finish within max stroke budget", () => {
    const manyPoints = Array.from({ length: 300 }, (_, i) => ({
      x: (i % 100) / 100,
      y: 0.2 + Math.floor(i / 100) * 0.25,
    }));

    const timeline = buildGiftRevealTimeline({
      text: "",
      textStyle: TOOLS.CUT,
      textSpecies: "white",
      lightMood: "noon",
      strokes: [{ type: TOOLS.CUT, species: "white", points: manyPoints }],
    });

    const pointSteps = timeline.filter((s) => s.type === "stroke-point");
    expect(pointSteps).toHaveLength(299);
    expect(pointSteps[0].delayMs).toBeLessThan(REVEAL_TIMING.defaultPointIntervalMs);
    expect(pointSteps[0].delayMs).toBeGreaterThanOrEqual(
      REVEAL_TIMING.minPointIntervalMs
    );
  });
});

describe("createGiftRevealPlayer", () => {
  test("starts on an untouched lawn and preserves cut text while replaying flower strokes", () => {
    const gardenState = createGardenState();
    const meadowScene = createSceneSpy();
    const clock = createFakeClock();
    let completed = false;

    const payload = {
      text: "bloom",
      textStyle: TOOLS.CUT,
      textSpecies: "white",
      lightMood: "twilight",
      strokes: [
        {
          type: TOOLS.FLOWERS,
          species: "pink",
          points: [
            { x: 0.15, y: 0.25 },
            { x: 0.35, y: 0.35 },
          ],
        },
      ],
    };

    const player = createGiftRevealPlayer({
      payload,
      gardenState,
      meadowScene,
      onComplete: () => {
        completed = true;
      },
      schedule: clock.schedule,
      cancelSchedule: clock.cancelSchedule,
    });

    player.start();

    // Immediately after start, lawn is untouched in sender's mood.
    const initial = gardenState.getSnapshot();
    expect(initial.text).toBe("");
    expect(initial.strokes).toHaveLength(0);
    expect(initial.lightMood).toBe("twilight");
    expect(meadowScene.snappedMoods).toEqual(["twilight"]);
    expect(completed).toBe(false);

    clock.flushAll();

    const finalState = gardenState.getSnapshot();
    expect(completed).toBe(true);
    expect(player.isRunning()).toBe(false);
    expect(finalState.text).toBe("bloom");
    expect(finalState.textStyle).toBe(TOOLS.CUT);
    expect(finalState.strokes).toHaveLength(1);
    expect(finalState.strokes[0].type).toBe(TOOLS.FLOWERS);
    expect(finalState.strokes[0].species).toBe("pink");
    expect(finalState.strokes[0].points).toHaveLength(2);
    expect(meadowScene.drawParticles).toHaveLength(2);
    expect(meadowScene.carveParticles).toBeGreaterThan(0);
  });

  test("blooms flower words with an extended left-to-right sweep", () => {
    const gardenState = createGardenState();
    const meadowScene = createSceneSpy();
    const clock = createFakeClock();

    const player = createGiftRevealPlayer({
      payload: {
        text: "spring",
        textStyle: TOOLS.FLOWERS,
        textSpecies: "lilac",
        lightMood: "morning",
        strokes: [],
      },
      gardenState,
      meadowScene,
      schedule: clock.schedule,
      cancelSchedule: clock.cancelSchedule,
    });

    player.start();
    clock.flushAll();

    const snapshot = gardenState.getSnapshot();
    expect(snapshot.text).toBe("spring");
    expect(snapshot.textStyle).toBe(TOOLS.FLOWERS);
    expect(snapshot.textSpecies).toBe("lilac");
    expect(meadowScene.bloomSweepHistory).toContain(REVEAL_TIMING.flowerWordSweepSec);
    expect(meadowScene.bloomSweepHistory[meadowScene.bloomSweepHistory.length - 1]).toBeNull();
  });

  test("cancel stops pending steps and cleans up open strokes without completing", () => {
    const gardenState = createGardenState();
    const meadowScene = createSceneSpy();
    const clock = createFakeClock();
    let completed = false;

    const player = createGiftRevealPlayer({
      payload: {
        text: "",
        textStyle: TOOLS.CUT,
        textSpecies: "white",
        lightMood: "noon",
        strokes: [
          {
            type: TOOLS.CUT,
            species: "white",
            points: [
              { x: 0.2, y: 0.2 },
              { x: 0.5, y: 0.5 },
              { x: 0.8, y: 0.8 },
            ],
          },
        ],
      },
      gardenState,
      meadowScene,
      onComplete: () => {
        completed = true;
      },
      schedule: clock.schedule,
      cancelSchedule: clock.cancelSchedule,
    });

    player.start();
    // Advance only to stroke-start.
    clock.stepNext();
    expect(gardenState.getSnapshot().activeStroke).not.toBeNull();

    player.cancel();
    expect(player.isRunning()).toBe(false);
    expect(clock.pendingCount()).toBe(0);
    expect(gardenState.getSnapshot().activeStroke).toBeNull();
    expect(completed).toBe(false);
    expect(
      meadowScene.revealProgressHistory[meadowScene.revealProgressHistory.length - 1]
    ).toBe(1);
  });

  test("instant mode hydrates immediately for reduced-motion preference", () => {
    const gardenState = createGardenState();
    const meadowScene = createSceneSpy();
    let completed = false;

    const player = createGiftRevealPlayer({
      payload: {
        text: "calm",
        textStyle: TOOLS.FLOWERS,
        textSpecies: "blue",
        lightMood: "golden-hour",
        strokes: [
          {
            type: TOOLS.CUT,
            species: "white",
            points: [
              { x: 0.2, y: 0.2 },
              { x: 0.4, y: 0.4 },
            ],
          },
        ],
      },
      gardenState,
      meadowScene,
      instant: true,
      onComplete: () => {
        completed = true;
      },
    });

    player.start();
    expect(completed).toBe(true);
    expect(player.isRunning()).toBe(false);
    expect(gardenState.getSnapshot().text).toBe("calm");
    expect(gardenState.getSnapshot().strokes).toHaveLength(1);
    expect(meadowScene.snappedMoods).toEqual(["golden-hour"]);
  });
});

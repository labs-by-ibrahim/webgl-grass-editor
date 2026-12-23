import { TOOLS } from "@/js/config/garden-config.js";

export const REVEAL_TIMING = {
  initialPauseMs: 650,
  cutWordSteps: 22,
  cutWordDurationMs: 1100,
  flowerWordSweepSec: 1.35,
  flowerWordSettleMs: 1550,
  betweenStrokePauseMs: 140,
  defaultPointIntervalMs: 22,
  minPointIntervalMs: 8,
  maxStrokesDurationMs: 3400,
  finishHoldMs: 320,
};

function computePointIntervalMs(strokes) {
  let totalPoints = 0;
  for (const stroke of strokes) {
    totalPoints += Math.max(0, stroke.points.length - 1);
  }
  if (totalPoints === 0) {
    return REVEAL_TIMING.defaultPointIntervalMs;
  }

  const naturalTotal = totalPoints * REVEAL_TIMING.defaultPointIntervalMs;
  if (naturalTotal <= REVEAL_TIMING.maxStrokesDurationMs) {
    return REVEAL_TIMING.defaultPointIntervalMs;
  }

  return Math.max(
    REVEAL_TIMING.minPointIntervalMs,
    Math.floor(REVEAL_TIMING.maxStrokesDurationMs / totalPoints)
  );
}

function appendWordSteps(steps, payload) {
  const cleanText = typeof payload.text === "string" ? payload.text.trim() : "";
  if (!cleanText) {
    return REVEAL_TIMING.initialPauseMs;
  }

  if (payload.textStyle === TOOLS.FLOWERS) {
    steps.push({
      type: "flower-word",
      delayMs: REVEAL_TIMING.initialPauseMs,
      text: payload.text,
      species: payload.textSpecies,
      sweepSec: REVEAL_TIMING.flowerWordSweepSec,
    });
    return REVEAL_TIMING.flowerWordSettleMs;
  }

  steps.push({
    type: "cut-word-start",
    delayMs: REVEAL_TIMING.initialPauseMs,
    text: payload.text,
  });

  const stepDelayMs = Math.round(
    REVEAL_TIMING.cutWordDurationMs / REVEAL_TIMING.cutWordSteps
  );
  for (let i = 1; i <= REVEAL_TIMING.cutWordSteps; i += 1) {
    steps.push({
      type: "cut-word-progress",
      delayMs: stepDelayMs,
      progress: i / REVEAL_TIMING.cutWordSteps,
      shouldEmitClippings: i % 3 === 1,
    });
  }

  return REVEAL_TIMING.betweenStrokePauseMs;
}

function appendStrokeSteps(steps, strokes, firstStrokeDelayMs) {
  if (!Array.isArray(strokes) || strokes.length === 0) {
    return firstStrokeDelayMs;
  }

  const pointIntervalMs = computePointIntervalMs(strokes);

  strokes.forEach((stroke, strokeIndex) => {
    if (!stroke.points || stroke.points.length === 0) {
      return;
    }

    steps.push({
      type: "stroke-start",
      delayMs:
        strokeIndex === 0
          ? firstStrokeDelayMs
          : REVEAL_TIMING.betweenStrokePauseMs,
      strokeType: stroke.type,
      species: stroke.species,
      point: stroke.points[0],
    });

    for (let i = 1; i < stroke.points.length; i += 1) {
      steps.push({
        type: "stroke-point",
        delayMs: pointIntervalMs,
        strokeType: stroke.type,
        species: stroke.species,
        point: stroke.points[i],
      });
    }

    steps.push({
      type: "stroke-end",
      delayMs: 0,
    });
  });

  return REVEAL_TIMING.finishHoldMs;
}

export function buildGiftRevealTimeline(payload) {
  if (!payload || typeof payload !== "object") {
    return [{ type: "complete", delayMs: 0 }];
  }

  const steps = [
    {
      type: "prepare",
      delayMs: 0,
      lightMood: payload.lightMood,
    },
  ];

  const postWordDelayMs = appendWordSteps(steps, payload);
  const strokes = Array.isArray(payload.strokes) ? payload.strokes : [];
  const finishDelayMs =
    strokes.length > 0
      ? appendStrokeSteps(steps, strokes, postWordDelayMs)
      : payload.text && payload.text.trim()
        ? Math.max(REVEAL_TIMING.finishHoldMs, postWordDelayMs)
        : REVEAL_TIMING.initialPauseMs;

  steps.push({
    type: "complete",
    delayMs: finishDelayMs,
  });

  return steps;
}

function applyRevealStep(step, { gardenState, meadowScene }) {
  switch (step.type) {
    case "prepare":
      meadowScene.setTextRevealProgress(1);
      meadowScene.setTextBloomSweep(null);
      gardenState.clearField();
      gardenState.setLightMood(step.lightMood);
      meadowScene.snapLightMood(step.lightMood);
      return;

    case "cut-word-start":
      meadowScene.setTextRevealProgress(0);
      gardenState.setTool(TOOLS.CUT);
      gardenState.setText(step.text);
      return;

    case "cut-word-progress":
      meadowScene.setTextRevealProgress(step.progress);
      if (step.shouldEmitClippings) {
        meadowScene.emitWordCarveParticles(step.progress);
      }
      return;

    case "flower-word":
      meadowScene.setTextBloomSweep(step.sweepSec);
      gardenState.setSpecies(step.species);
      gardenState.setTool(TOOLS.FLOWERS);
      gardenState.setText(step.text);
      meadowScene.setTextBloomSweep(null);
      return;

    case "stroke-start": {
      const stroke = gardenState.startStroke(step.point.x, step.point.y, {
        type: step.strokeType,
        species: step.species,
      });
      meadowScene.emitDrawParticles(step.point.x, step.point.y, stroke);
      return;
    }

    case "stroke-point": {
      const moved = gardenState.appendStrokePoint(step.point.x, step.point.y);
      if (moved) {
        meadowScene.emitDrawParticles(step.point.x, step.point.y, moved.stroke);
      }
      return;
    }

    case "stroke-end":
      gardenState.finishStroke();
      return;

    default:
      return;
  }
}

export function createGiftRevealPlayer({
  payload,
  gardenState,
  meadowScene,
  onComplete = null,
  instant = false,
  schedule = (fn, ms) => window.setTimeout(fn, ms),
  cancelSchedule = (id) => window.clearTimeout(id),
}) {
  let timerId = null;
  let running = false;
  let timeline = [];
  let stepIndex = 0;

  function clearTimer() {
    if (timerId !== null) {
      cancelSchedule(timerId);
      timerId = null;
    }
  }

  function advanceQueue() {
    while (running && stepIndex < timeline.length) {
      const step = timeline[stepIndex];
      if (step.delayMs > 0) {
        timerId = schedule(() => {
          timerId = null;
          if (!running) {
            return;
          }
          stepIndex += 1;
          if (step.type === "complete") {
            running = false;
            onComplete?.();
            return;
          }
          applyRevealStep(step, { gardenState, meadowScene });
          advanceQueue();
        }, step.delayMs);
        return;
      }

      stepIndex += 1;
      if (step.type === "complete") {
        running = false;
        onComplete?.();
        return;
      }
      applyRevealStep(step, { gardenState, meadowScene });
    }
  }

  function start() {
    cancel();
    if (instant) {
      meadowScene.setTextRevealProgress(1);
      meadowScene.setTextBloomSweep(null);
      gardenState.hydrateFromShare(payload);
      meadowScene.snapLightMood(payload.lightMood);
      onComplete?.();
      return;
    }

    timeline = buildGiftRevealTimeline(payload);
    stepIndex = 0;
    running = true;
    advanceQueue();
  }

  function cancel() {
    clearTimer();
    if (running) {
      running = false;
      gardenState.finishStroke();
    }
    meadowScene.setTextRevealProgress(1);
    meadowScene.setTextBloomSweep(null);
  }

  return {
    start,
    cancel,
    isRunning: () => running,
  };
}

import { clamp, lerp } from "@/js/utils/math.js";

export const LIGHT_MOODS = Object.freeze([
  {
    key: "morning",
    label: "Morning",
    sunTint: [0.89, 0.96, 1.08],
    shadowTint: [0.74, 0.92, 1.06],
    sheenColor: [0.86, 0.97, 1.0],
    canopyAngle: [-0.46, 0.78],
    canopyStretch: 1.08,
    sheenGain: 1.15,
    dewStrength: 0.92,
    butterflyAlpha: 1.0,
    fireflyIntensity: 0.0,
    flowerLightMin: 0.68,
    flowerLightMax: 1.05,
  },
  {
    key: "noon",
    label: "Noon",
    sunTint: [1.0, 1.0, 1.0],
    shadowTint: [1.0, 1.0, 1.0],
    sheenColor: [0.95, 0.99, 0.72],
    canopyAngle: [0.62, 0.72],
    canopyStretch: 1.0,
    sheenGain: 1.0,
    dewStrength: 0.0,
    butterflyAlpha: 1.0,
    fireflyIntensity: 0.0,
    flowerLightMin: 0.62,
    flowerLightMax: 1.08,
  },
  {
    key: "golden",
    label: "Golden Hour",
    sunTint: [1.22, 0.90, 0.54],
    shadowTint: [0.54, 0.74, 0.58],
    sheenColor: [1.0, 0.80, 0.34],
    canopyAngle: [0.92, 0.42],
    canopyStretch: 1.48,
    sheenGain: 1.85,
    dewStrength: 0.08,
    butterflyAlpha: 1.0,
    fireflyIntensity: 0.14,
    flowerLightMin: 0.54,
    flowerLightMax: 1.14,
  },
  {
    key: "twilight",
    label: "Twilight",
    sunTint: [0.38, 0.56, 0.82],
    shadowTint: [0.22, 0.33, 0.58],
    sheenColor: [0.62, 0.82, 1.0],
    canopyAngle: [0.54, 0.82],
    canopyStretch: 1.15,
    sheenGain: 0.95,
    dewStrength: 0.25,
    butterflyAlpha: 0.0,
    fireflyIntensity: 1.0,
    flowerLightMin: 0.34,
    flowerLightMax: 0.72,
  },
]);

export const LIGHT_MOOD_MAP = Object.freeze(
  Object.fromEntries(LIGHT_MOODS.map((mood) => [mood.key, mood]))
);

export const DEFAULT_LIGHT_MOOD = "noon";

export function isValidLightMood(key) {
  return typeof key === "string" && Boolean(LIGHT_MOOD_MAP[key]);
}

function cloneMoodValues(mood) {
  return {
    sunTint: [...mood.sunTint],
    shadowTint: [...mood.shadowTint],
    sheenColor: [...mood.sheenColor],
    canopyAngle: [...mood.canopyAngle],
    canopyStretch: mood.canopyStretch,
    sheenGain: mood.sheenGain,
    dewStrength: mood.dewStrength,
    butterflyAlpha: mood.butterflyAlpha,
    fireflyIntensity: mood.fireflyIntensity,
    flowerLightMin: mood.flowerLightMin,
    flowerLightMax: mood.flowerLightMax,
  };
}

export function createMoodBlender(initialMoodKey = DEFAULT_LIGHT_MOOD) {
  const startMood = LIGHT_MOOD_MAP[initialMoodKey] || LIGHT_MOOD_MAP[DEFAULT_LIGHT_MOOD];
  let targetKey = startMood.key;
  let target = startMood;
  const current = cloneMoodValues(startMood);

  function setTargetMood(moodKey) {
    if (!isValidLightMood(moodKey)) {
      return;
    }
    targetKey = moodKey;
    target = LIGHT_MOOD_MAP[moodKey];
  }

  function snapToMood(moodKey) {
    setTargetMood(moodKey);
    const snapped = cloneMoodValues(target);
    Object.assign(current, snapped);
  }

  function update(dt) {
    const safeDt = clamp(0, 0.05, dt);
    if (safeDt <= 0) {
      return current;
    }
    const factor = 1 - Math.exp(-safeDt * 2.8);

    for (let i = 0; i < 3; i += 1) {
      current.sunTint[i] = lerp(current.sunTint[i], target.sunTint[i], factor);
      current.shadowTint[i] = lerp(current.shadowTint[i], target.shadowTint[i], factor);
      current.sheenColor[i] = lerp(current.sheenColor[i], target.sheenColor[i], factor);
    }
    for (let i = 0; i < 2; i += 1) {
      current.canopyAngle[i] = lerp(current.canopyAngle[i], target.canopyAngle[i], factor);
    }

    current.canopyStretch = lerp(current.canopyStretch, target.canopyStretch, factor);
    current.sheenGain = lerp(current.sheenGain, target.sheenGain, factor);
    current.dewStrength = lerp(current.dewStrength, target.dewStrength, factor);
    current.butterflyAlpha = lerp(current.butterflyAlpha, target.butterflyAlpha, factor);
    current.fireflyIntensity = lerp(current.fireflyIntensity, target.fireflyIntensity, factor);
    current.flowerLightMin = lerp(current.flowerLightMin, target.flowerLightMin, factor);
    current.flowerLightMax = lerp(current.flowerLightMax, target.flowerLightMax, factor);
    return current;
  }

  return {
    getTargetKey: () => targetKey,
    getValues: () => current,
    setTargetMood,
    snapToMood,
    update,
  };
}

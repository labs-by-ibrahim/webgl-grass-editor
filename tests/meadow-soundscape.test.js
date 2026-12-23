import { describe, expect, test } from "bun:test";
import {
  computeRainAudioParams,
  computeWindEnvelope,
  createMeadowSoundscape,
  pickBloomFrequency,
} from "@/js/audio/meadow-soundscape.js";

describe("meadow-soundscape acoustic helpers", () => {
  test("pickBloomFrequency ascends monotonically with vertical cursor height and clamps bounds", () => {
    const low = pickBloomFrequency(0.05, 0);
    const mid = pickBloomFrequency(0.5, 0);
    const high = pickBloomFrequency(0.95, 0);

    expect(low).toBeLessThan(mid);
    expect(mid).toBeLessThan(high);
    expect(pickBloomFrequency(-2, 0)).toBe(pickBloomFrequency(0, 0));
    expect(pickBloomFrequency(4, 0)).toBe(pickBloomFrequency(1, 0));
  });

  test("computeWindEnvelope produces smooth bounded breeze gain and filter cutoffs", () => {
    const gains = [];
    for (let t = 0; t <= 20; t += 0.5) {
      const env = computeWindEnvelope(t);
      expect(env.energy).toBeGreaterThanOrEqual(0);
      expect(env.energy).toBeLessThanOrEqual(1);
      expect(env.cutoffHz).toBeGreaterThanOrEqual(240);
      expect(env.cutoffHz).toBeLessThanOrEqual(660);
      gains.push(env.gain);
    }

    expect(Math.max(...gains) - Math.min(...gains)).toBeGreaterThan(0.03);
  });

  test("computeRainAudioParams scales patter and mist smoothly with rain intensity", () => {
    const dry = computeRainAudioParams(0);
    const storm = computeRainAudioParams(1);

    expect(dry.patterGain).toBe(0);
    expect(dry.mistGain).toBe(0);
    expect(storm.patterGain).toBeGreaterThan(0.05);
    expect(storm.mistGain).toBeGreaterThan(0.02);
  });
});

describe("createMeadowSoundscape", () => {
  test("starts muted by default and safely no-ops without AudioContext", async () => {
    const sound = createMeadowSoundscape();
    expect(sound.isEnabled()).toBe(false);

    const states = [];
    const unsubscribe = sound.subscribe((value) => states.push(value));
    expect(states).toEqual([false]);

    sound.update(1.2, { rainIntensity: 0.5 });
    sound.playCutRustle();
    sound.playBloomPluck(0.6, 2);
    sound.playWordBloom(1);

    const enabled = await sound.toggle();
    expect(enabled).toBe(false);
    unsubscribe();
    sound.destroy();
  });
});

import { clamp } from "@/js/utils/math.js";

// D major pentatonic frequencies spanning D4 to B5 for warm botanical plucks.
const PENTATONIC_SCALE_HZ = Object.freeze([
  293.66, 329.63, 369.99, 440.0, 493.88,
  587.33, 659.25, 739.99, 880.0, 987.77,
]);

const SPECIES_TIMBRE_RATIO = Object.freeze([2.0, 1.5, 2.0, 3.0, 1.5, 2.5]);
const CUT_COOLDOWN_SEC = 0.075;
const PLUCK_COOLDOWN_SEC = 0.085;

export function computeWindEnvelope(elapsedTime) {
  const slowSwell = 0.5 + 0.5 * Math.sin(elapsedTime * 0.34);
  const gust = 0.5 + 0.5 * Math.sin(elapsedTime * 0.89 + 1.4);
  const ripple = 0.5 + 0.5 * Math.sin(elapsedTime * 1.9 + 0.6);
  const energy = clamp(0, 1, slowSwell * 0.52 + gust * 0.34 + ripple * 0.14);
  return {
    energy,
    gain: 0.032 + energy * 0.072,
    cutoffHz: 240 + energy * 420,
    airCutoffHz: 1100 + energy * 1050,
  };
}

export function pickBloomFrequency(normalizedY, speciesId = 0) {
  const safeY = clamp(0, 1, normalizedY);
  const index = Math.min(
    PENTATONIC_SCALE_HZ.length - 1,
    Math.floor(safeY * PENTATONIC_SCALE_HZ.length)
  );
  const baseHz = PENTATONIC_SCALE_HZ[index];
  const detuneFactor = 1 + ((speciesId % 3) - 1) * 0.0025;
  return baseHz * detuneFactor;
}

export function computeRainAudioParams(rainIntensity) {
  const level = clamp(0, 1, rainIntensity);
  return {
    patterGain: level * 0.095,
    mistGain: level * 0.042,
    patterCutoffHz: 780 + level * 720,
  };
}

function createPinkNoiseBuffer(ctx, durationSec = 3) {
  const frameCount = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, frameCount, ctx.sampleRate);
  const output = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;

  for (let i = 0; i < frameCount; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.065;
    b6 = white * 0.115926;
  }

  return buffer;
}

function createWhiteNoiseBuffer(ctx, durationSec = 2) {
  const frameCount = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, frameCount, ctx.sampleRate);
  const output = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i += 1) {
    output[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function getAudioContextCtor() {
  if (typeof window === "undefined") {
    return null;
  }
  return window.AudioContext || window.webkitAudioContext || null;
}

export function createMeadowSoundscape() {
  const listeners = new Set();
  let enabled = false;
  let ctx = null;
  let masterGain = null;
  let windFilter = null;
  let windAirFilter = null;
  let windGain = null;
  let rainPatterFilter = null;
  let rainPatterGain = null;
  let rainMistGain = null;
  let whiteNoiseBuffer = null;
  let loopedSources = [];

  let lastCutTime = -10;
  let lastPluckTime = -10;
  let nextBirdTime = 4.5 + Math.random() * 4.5;

  function emitState() {
    for (const listener of listeners) {
      listener(enabled);
    }
  }

  function buildAudioGraph() {
    const AudioCtx = getAudioContextCtor();
    if (!AudioCtx) {
      return false;
    }

    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.connect(ctx.destination);

    const pinkBuffer = createPinkNoiseBuffer(ctx, 3);
    whiteNoiseBuffer = createWhiteNoiseBuffer(ctx, 2);

    const windSource = ctx.createBufferSource();
    windSource.buffer = pinkBuffer;
    windSource.loop = true;

    windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 360;
    windFilter.Q.value = 0.85;

    windAirFilter = ctx.createBiquadFilter();
    windAirFilter.type = "bandpass";
    windAirFilter.frequency.value = 1500;
    windAirFilter.Q.value = 1.4;

    const windAirGain = ctx.createGain();
    windAirGain.gain.value = 0.28;

    windGain = ctx.createGain();
    windGain.gain.value = 0.045;

    windSource.connect(windFilter);
    windSource.connect(windAirFilter);
    windFilter.connect(windGain);
    windAirFilter.connect(windAirGain);
    windAirGain.connect(windGain);
    windGain.connect(masterGain);

    const rainSource = ctx.createBufferSource();
    rainSource.buffer = whiteNoiseBuffer;
    rainSource.loop = true;

    rainPatterFilter = ctx.createBiquadFilter();
    rainPatterFilter.type = "bandpass";
    rainPatterFilter.frequency.value = 1100;
    rainPatterFilter.Q.value = 0.7;

    rainPatterGain = ctx.createGain();
    rainPatterGain.gain.value = 0.0001;

    const rainMistFilter = ctx.createBiquadFilter();
    rainMistFilter.type = "highpass";
    rainMistFilter.frequency.value = 3200;

    rainMistGain = ctx.createGain();
    rainMistGain.gain.value = 0.0001;

    rainSource.connect(rainPatterFilter);
    rainSource.connect(rainMistFilter);
    rainPatterFilter.connect(rainPatterGain);
    rainMistFilter.connect(rainMistGain);
    rainPatterGain.connect(masterGain);
    rainMistGain.connect(masterGain);

    windSource.start();
    rainSource.start();
    loopedSources = [windSource, rainSource];
    return true;
  }

  function triggerBirdChirp() {
    if (!ctx || !masterGain || !enabled) {
      return;
    }

    const now = ctx.currentTime;
    const notes = Math.random() < 0.55 ? 2 : 3;
    const baseHz = 2250 + Math.random() * 950;

    for (let i = 0; i < notes; i += 1) {
      const start = now + i * (0.11 + Math.random() * 0.06);
      const duration = 0.08 + Math.random() * 0.05;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      const noteStartHz = baseHz * (1 + i * 0.08);
      const glideHz = noteStartHz * (Math.random() < 0.5 ? 1.18 : 0.86);
      osc.frequency.setValueAtTime(noteStartHz, start);
      osc.frequency.exponentialRampToValueAtTime(glideHz, start + duration);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.022, start + duration * 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    }
  }

  async function setEnabled(nextEnabled) {
    const desired = Boolean(nextEnabled);
    if (desired === enabled) {
      return enabled;
    }

    if (desired) {
      if (!ctx && !buildAudioGraph()) {
        return false;
      }
      try {
        if (ctx.state === "suspended") {
          await ctx.resume();
        }
      } catch (error) {
        console.warn("Could not resume Web Audio context:", error?.message || error);
        return false;
      }

      enabled = true;
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
      masterGain.gain.linearRampToValueAtTime(0.85, now + 0.42);
      emitState();
      return true;
    }

    enabled = false;
    if (ctx && masterGain) {
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(Math.max(0.0001, masterGain.gain.value), now);
      masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.28);
    }
    emitState();
    return false;
  }

  function toggle() {
    return setEnabled(!enabled);
  }

  function update(elapsedTime, { rainIntensity = 0 } = {}) {
    if (!enabled || !ctx) {
      return;
    }

    const now = ctx.currentTime;
    const wind = computeWindEnvelope(elapsedTime);
    windFilter.frequency.setTargetAtTime(wind.cutoffHz, now, 0.22);
    windAirFilter.frequency.setTargetAtTime(wind.airCutoffHz, now, 0.25);
    windGain.gain.setTargetAtTime(wind.gain, now, 0.25);

    const rain = computeRainAudioParams(rainIntensity);
    rainPatterFilter.frequency.setTargetAtTime(rain.patterCutoffHz, now, 0.18);
    rainPatterGain.gain.setTargetAtTime(Math.max(0.0001, rain.patterGain), now, 0.22);
    rainMistGain.gain.setTargetAtTime(Math.max(0.0001, rain.mistGain), now, 0.22);

    if (rainIntensity < 0.25 && elapsedTime >= nextBirdTime) {
      triggerBirdChirp();
      nextBirdTime = elapsedTime + 6.0 + Math.random() * 8.5;
    }
  }

  function playCutRustle() {
    if (!enabled || !ctx || !whiteNoiseBuffer) {
      return;
    }
    const now = ctx.currentTime;
    if (now - lastCutTime < CUT_COOLDOWN_SEC) {
      return;
    }
    lastCutTime = now;

    const source = ctx.createBufferSource();
    source.buffer = whiteNoiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2100 + Math.random() * 1100;
    filter.Q.value = 1.8;

    const gain = ctx.createGain();
    const duration = 0.055 + Math.random() * 0.03;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.052, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);

    const offset = Math.random() * 1.4;
    source.start(now, offset, duration + 0.01);
  }

  function playBloomPluck(normalizedY, speciesId = 0, { delay = 0, bypassCooldown = false } = {}) {
    if (!enabled || !ctx || !masterGain) {
      return;
    }
    const now = ctx.currentTime;
    if (!bypassCooldown && now - lastPluckTime < PLUCK_COOLDOWN_SEC) {
      return;
    }
    if (!bypassCooldown) {
      lastPluckTime = now;
    }

    const start = now + delay;
    const freq = pickBloomFrequency(normalizedY, speciesId);
    const overtoneRatio =
      SPECIES_TIMBRE_RATIO[Math.abs(speciesId) % SPECIES_TIMBRE_RATIO.length];

    const fundamental = ctx.createOscillator();
    fundamental.type = "sine";
    fundamental.frequency.setValueAtTime(freq, start);

    const overtone = ctx.createOscillator();
    overtone.type = "triangle";
    overtone.frequency.setValueAtTime(freq * overtoneRatio, start);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.value = 0.14;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.setValueAtTime(freq * 4.5, start);
    lowpass.frequency.exponentialRampToValueAtTime(freq * 1.3, start + 0.55);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(0.075, start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 0.62);

    fundamental.connect(lowpass);
    overtone.connect(overtoneGain);
    overtoneGain.connect(lowpass);
    lowpass.connect(env);
    env.connect(masterGain);

    fundamental.start(start);
    overtone.start(start);
    fundamental.stop(start + 0.66);
    overtone.stop(start + 0.66);
  }

  function playWordBloom(speciesId = 0) {
    if (!enabled || !ctx) {
      return;
    }
    playBloomPluck(0.32, speciesId, { delay: 0, bypassCooldown: true });
    playBloomPluck(0.58, speciesId, { delay: 0.075, bypassCooldown: true });
    playBloomPluck(0.82, speciesId, { delay: 0.15, bypassCooldown: true });
  }

  function subscribe(listener) {
    listeners.add(listener);
    listener(enabled);
    return () => listeners.delete(listener);
  }

  function destroy() {
    enabled = false;
    listeners.clear();
    for (const source of loopedSources) {
      try {
        source.stop();
      } catch (error) {
        console.warn("Audio source already stopped:", error?.message || error);
      }
    }
    loopedSources = [];
    if (ctx) {
      ctx.close().catch((error) => {
        console.warn("AudioContext close warning:", error?.message || error);
      });
      ctx = null;
    }
  }

  return {
    isEnabled: () => enabled,
    setEnabled,
    toggle,
    subscribe,
    update,
    playCutRustle,
    playBloomPluck,
    playWordBloom,
    destroy,
  };
}

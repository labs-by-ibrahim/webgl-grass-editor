import {
  FLOWER_SPECIES_MAP,
  SHARE_LIMITS,
  TOOLS,
} from "@/js/config/garden-config.js";
import {
  DEFAULT_LIGHT_MOOD,
  isValidLightMood,
} from "@/js/config/light-moods.js";
import { clamp } from "@/js/utils/math.js";

function toBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(encoded) {
  const padded = encoded.replace(/-/g, "+").replace(/_/g, "/");
  const remainder = padded.length % 4;
  const normalized = remainder === 0 ? padded : padded + "=".repeat(4 - remainder);
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function quantizeCoord(value) {
  return Math.round(clamp(0, 1, value) * SHARE_LIMITS.coordScale);
}

function dequantizeCoord(rawValue) {
  if (typeof rawValue !== "number" || !Number.isFinite(rawValue)) {
    return null;
  }
  return clamp(0, 1, rawValue / SHARE_LIMITS.coordScale);
}

function compactStroke(stroke) {
  const flatPoints = [];
  for (const point of stroke.points.slice(0, SHARE_LIMITS.maxPointsPerStroke)) {
    flatPoints.push(quantizeCoord(point.x), quantizeCoord(point.y));
  }
  return {
    t: stroke.type === TOOLS.FLOWERS ? "f" : "c",
    s: stroke.species,
    p: flatPoints,
  };
}

function parseStroke(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.p)) {
    return null;
  }

  const type = raw.t === "f" ? TOOLS.FLOWERS : raw.t === "c" ? TOOLS.CUT : null;
  if (!type) {
    return null;
  }

  const species =
    typeof raw.s === "string" && FLOWER_SPECIES_MAP[raw.s] ? raw.s : "white";

  const maxValues = SHARE_LIMITS.maxPointsPerStroke * 2;
  const points = [];
  const limit = Math.min(raw.p.length, maxValues);

  for (let i = 0; i + 1 < limit; i += 2) {
    const x = dequantizeCoord(raw.p[i]);
    const y = dequantizeCoord(raw.p[i + 1]);
    if (x !== null && y !== null) {
      points.push({ x, y });
    }
  }

  if (points.length === 0) {
    return null;
  }
  return { type, species, points };
}

export function encodeGardenToHash(snapshot) {
  const compact = {
    v: 1,
    m: snapshot.text.slice(0, SHARE_LIMITS.maxTextLength),
    ms: snapshot.textStyle === TOOLS.FLOWERS ? "f" : "c",
    mc: snapshot.textSpecies,
    mo: isValidLightMood(snapshot.lightMood)
      ? snapshot.lightMood
      : DEFAULT_LIGHT_MOOD,
    k: snapshot.strokes.slice(-SHARE_LIMITS.maxStrokes).map(compactStroke),
  };

  const encodedBytes = new TextEncoder().encode(JSON.stringify(compact));
  return `${SHARE_LIMITS.hashPrefix}${toBase64Url(encodedBytes)}`;
}

export function decodeGardenFromHash(hashString) {
  if (
    typeof hashString !== "string" ||
    !hashString.startsWith(SHARE_LIMITS.hashPrefix) ||
    hashString.length > SHARE_LIMITS.maxHashLength
  ) {
    return null;
  }

  const encoded = hashString.slice(SHARE_LIMITS.hashPrefix.length);
  if (!encoded || !/^[A-Za-z0-9_-]+$/.test(encoded)) {
    return null;
  }

  try {
    const decodedText = new TextDecoder().decode(fromBase64Url(encoded));
    const parsed = JSON.parse(decodedText);
    if (!parsed || typeof parsed !== "object" || parsed.v !== 1) {
      return null;
    }

    const text =
      typeof parsed.m === "string"
        ? parsed.m.replace(/[\r\n\t]+/g, " ").slice(0, SHARE_LIMITS.maxTextLength)
        : "";

    const textStyle = parsed.ms === "f" ? TOOLS.FLOWERS : TOOLS.CUT;
    const textSpecies =
      typeof parsed.mc === "string" && FLOWER_SPECIES_MAP[parsed.mc]
        ? parsed.mc
        : "white";
    const lightMood = isValidLightMood(parsed.mo)
      ? parsed.mo
      : DEFAULT_LIGHT_MOOD;

    const strokes = Array.isArray(parsed.k)
      ? parsed.k
          .slice(0, SHARE_LIMITS.maxStrokes)
          .map(parseStroke)
          .filter(Boolean)
      : [];

    return { text, textStyle, textSpecies, lightMood, strokes };
  } catch (error) {
    console.warn("Ignored invalid shared garden hash:", error?.message || error);
    return null;
  }
}

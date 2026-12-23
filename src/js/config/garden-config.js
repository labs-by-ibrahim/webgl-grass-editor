export const TOOLS = Object.freeze({
  CUT: "cut",
  FLOWERS: "flowers",
});

export const FLOWER_SPECIES = Object.freeze([
  { key: "white", id: 0, label: "Daisy", color: "#f6f5ee" },
  { key: "pink", id: 1, label: "Rose", color: "#f09ab2" },
  { key: "yellow", id: 2, label: "Marigold", color: "#f2b82e" },
  { key: "lilac", id: 3, label: "Violet", color: "#b68ee6" },
  { key: "crimson", id: 4, label: "Poppy", color: "#d6302a" },
  { key: "blue", id: 5, label: "Forget-me-not", color: "#68a8ea" },
  { key: "mixed", id: -1, label: "Mixed", color: "#d6a4c8" },
]);

export const FLOWER_SPECIES_MAP = Object.freeze(
  Object.fromEntries(FLOWER_SPECIES.map((item) => [item.key, item]))
);

export const INDIVIDUAL_SPECIES_IDS = Object.freeze([0, 1, 2, 3, 4, 5]);

export const MEADOW_CONFIG = Object.freeze({
  aspect: 4 / 3,
  edgeMargin: 0.024,
  bladeCount: 115000,
  bladeSegments: 4,
  maskWidth: 512,
  maskHeight: 384,
  maxFlowers: 5200,
  maxPetals: 360,
  cutBrushRadius: 0.042,
  flowerBrushSpacing: 0.017,
  flowerClusterSize: 2,
  minPointDistance: 0.0045,
  butterflyCount: 3,
});

export const SHARE_LIMITS = Object.freeze({
  hashPrefix: "#g=",
  maxHashLength: 12000,
  maxTextLength: 32,
  maxStrokes: 80,
  maxPointsPerStroke: 220,
  coordScale: 999,
});

export function resolveSpeciesId(speciesKey, seedValue) {
  const entry = FLOWER_SPECIES_MAP[speciesKey];
  if (!entry || entry.id < 0) {
    const index = Math.floor(Math.abs(seedValue * 997.3)) % INDIVIDUAL_SPECIES_IDS.length;
    return INDIVIDUAL_SPECIES_IDS[index];
  }
  return entry.id;
}

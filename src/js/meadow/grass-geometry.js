import { Geometry } from "ogl";
import { MEADOW_CONFIG } from "@/js/config/garden-config.js";

function buildBladeMesh(segments) {
  const vertexCount = segments * 2 + 1;
  const positions = new Float32Array(vertexCount * 2);
  const indices = new Uint16Array((segments * 2 - 1) * 3);

  for (let i = 0; i < segments; i += 1) {
    const t = i / segments;
    const offset = i * 4;
    positions[offset] = -0.5;
    positions[offset + 1] = t;
    positions[offset + 2] = 0.5;
    positions[offset + 3] = t;
  }

  positions[segments * 4] = 0.0;
  positions[segments * 4 + 1] = 1.0;

  let ptr = 0;
  for (let i = 0; i < segments - 1; i += 1) {
    const bl = i * 2;
    const br = bl + 1;
    const tl = bl + 2;
    const tr = bl + 3;
    indices[ptr++] = bl;
    indices[ptr++] = br;
    indices[ptr++] = tl;
    indices[ptr++] = br;
    indices[ptr++] = tr;
    indices[ptr++] = tl;
  }

  const tipIndex = segments * 2;
  const lastLeft = tipIndex - 2;
  const lastRight = tipIndex - 1;
  indices[ptr++] = lastLeft;
  indices[ptr++] = lastRight;
  indices[ptr++] = tipIndex;

  return { positions, indices };
}

function createSeededRandom(seed = 4219) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function createGrassGeometry(gl) {
  const { bladeCount, bladeSegments, aspect } = MEADOW_CONFIG;
  const { positions, indices } = buildBladeMesh(bladeSegments);
  const rand = createSeededRandom(20261222);

  const cols = Math.round(Math.sqrt(bladeCount * aspect));
  const rows = Math.round(bladeCount / cols);
  const actualCount = cols * rows;

  const offsets = new Float32Array(actualCount * 2);
  const params = new Float32Array(actualCount * 4);
  const colorVar = new Float32Array(actualCount * 3);

  // Shuffled draw order prevents directional grid banding under painter's-order blending.
  const order = new Uint32Array(actualCount);
  for (let i = 0; i < actualCount; i += 1) {
    order[i] = i;
  }
  for (let i = actualCount - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }

  for (let idx = 0; idx < actualCount; idx += 1) {
    const cell = order[idx];
    const row = Math.floor(cell / cols);
    const col = cell % cols;

    const u = 0.004 + ((col + rand()) / cols) * 0.992;
    const v = 0.004 + ((row + rand()) / rows) * 0.992;

    offsets[idx * 2] = u;
    offsets[idx * 2 + 1] = v;

    const height = 0.022 + rand() * 0.020;
    const width = 0.00145 + rand() * 0.00125;
    const angle = rand() * Math.PI * 2;
    const phase = rand();

    params[idx * 4] = height;
    params[idx * 4 + 1] = width;
    params[idx * 4 + 2] = angle;
    params[idx * 4 + 3] = phase;

    colorVar[idx * 3] = rand();
    colorVar[idx * 3 + 1] = rand();
    colorVar[idx * 3 + 2] = rand();
  }

  return new Geometry(gl, {
    position: { size: 2, data: positions },
    index: { data: indices },
    aOffset: { instanced: 1, size: 2, data: offsets },
    aParams: { instanced: 1, size: 4, data: params },
    aColorVar: { instanced: 1, size: 3, data: colorVar },
  });
}

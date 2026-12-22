import { Geometry } from "ogl";
import { MEADOW_CONFIG } from "@/js/config/garden-config.js";
import { clamp, lerp } from "@/js/utils/math.js";

export const BUTTERFLY_SPECIES = Object.freeze([
  { id: 0, key: "morpho", label: "Blue Morpho" },
  { id: 1, key: "monarch", label: "Monarch" },
  { id: 2, key: "swallowtail", label: "Swallowtail" },
  { id: 3, key: "painted-lady", label: "Painted Lady" },
]);

export const BUTTERFLY_STATES = Object.freeze({
  FLYING: "flying",
  DESCENDING: "descending",
  LANDED: "landed",
  TAKING_OFF: "taking-off",
  STARTLED: "startled",
});

const BOUNDS_MIN = 0.07;
const BOUNDS_MAX = 0.93;
const TARGET_MIN = 0.13;
const TARGET_MAX = 0.87;
const ARRIVAL_RADIUS = 0.065;
const CURSOR_FLIGHT_RADIUS = 0.17;
const CURSOR_LANDED_RADIUS = 0.15;
const LANDED_ALTITUDE = 0.04;

function wrapAngleDelta(delta) {
  let wrapped = delta;
  while (wrapped > Math.PI) wrapped -= Math.PI * 2;
  while (wrapped < -Math.PI) wrapped += Math.PI * 2;
  return wrapped;
}

function shuffledSpeciesIds(count, rng) {
  const pool = BUTTERFLY_SPECIES.map((item) => item.id);
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const swap = pool[i];
    pool[i] = pool[j];
    pool[j] = swap;
  }
  const result = [];
  for (let i = 0; i < count; i += 1) {
    result.push(pool[i % pool.length]);
  }
  return result;
}

function pickNextTarget(agent, flowers) {
  const rng = agent.rng;
  if (flowers && flowers.length > 0 && rng() < 0.55) {
    const pick = flowers[Math.floor(rng() * flowers.length)];
    return {
      x: clamp(TARGET_MIN, TARGET_MAX, pick.x + (rng() - 0.5) * 0.04),
      y: clamp(TARGET_MIN, TARGET_MAX, pick.y + (rng() - 0.5) * 0.04),
      isFlowerSpot: true,
    };
  }

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const tx = TARGET_MIN + rng() * (TARGET_MAX - TARGET_MIN);
    const ty = TARGET_MIN + rng() * (TARGET_MAX - TARGET_MIN);
    const dist = Math.hypot((tx - agent.x) * MEADOW_CONFIG.aspect, ty - agent.y);
    if (dist > 0.25 || attempt === 5) {
      return { x: tx, y: ty, isFlowerSpot: false };
    }
  }
  return { x: 0.5, y: 0.5, isFlowerSpot: false };
}

function createButterflyAgent(index, speciesId, rng) {
  const sectorAngle = (index / 3) * Math.PI * 2 + rng() * 1.4;
  const sectorRadius = 0.16 + rng() * 0.22;
  const startX = clamp(0.16, 0.84, 0.5 + Math.cos(sectorAngle) * sectorRadius);
  const startY = clamp(0.16, 0.84, 0.5 + Math.sin(sectorAngle) * sectorRadius);
  const heading = rng() * Math.PI * 2 - Math.PI;
  const baseSpeed = 0.070 + rng() * 0.046;

  const startLanded = index === 2 && rng() < 0.45;
  const agent = {
    id: index,
    speciesId,
    state: startLanded ? BUTTERFLY_STATES.LANDED : BUTTERFLY_STATES.FLYING,
    x: startX,
    y: startY,
    vx: startLanded ? 0 : Math.cos(heading) * baseSpeed,
    vy: startLanded ? 0 : Math.sin(heading) * baseSpeed,
    heading,
    size: 0.023 + rng() * 0.006,
    baseSpeed,
    turnAgility: 1.85 + rng() * 1.35,
    flapRate: 11.2 + rng() * 5.8,
    seed: rng(),
    altitude: startLanded ? LANDED_ALTITUDE : 0.48 + rng() * 0.36,
    targetAltitude: 0.55 + rng() * 0.32,
    wingPhase: rng() * Math.PI * 2,
    wingFold: startLanded ? 0.35 + rng() * 0.4 : 0.3 + rng() * 0.65,
    bank: 0,
    isGliding: rng() < 0.35,
    cadenceTimer: 0.3 + rng() * 1.4,
    stateTimer: startLanded ? 1.4 + rng() * 2.4 : 0,
    landCooldown: 2.2 + index * 2.8 + rng() * 4.5,
    wanderPhase: rng() * Math.PI * 2,
    wanderFreq: 0.68 + rng() * 0.72,
    speedFreq: 0.45 + rng() * 0.65,
    baskFreq: 0.55 + rng() * 0.45,
    startleAngle: heading,
    targetX: 0.5,
    targetY: 0.5,
    rng,
  };

  const next = pickNextTarget(agent, null);
  agent.targetX = next.x;
  agent.targetY = next.y;
  return agent;
}

function triggerStartle(agent, pointerX, pointerY) {
  const aspect = MEADOW_CONFIG.aspect;
  const awayX = (agent.x - pointerX) * aspect;
  const awayY = agent.y - pointerY;
  const awayAngle = Math.hypot(awayX, awayY) > 0.0001
    ? Math.atan2(awayY, awayX)
    : agent.rng() * Math.PI * 2;

  const jink = (agent.rng() - 0.5) * 1.15;
  agent.state = BUTTERFLY_STATES.STARTLED;
  agent.startleAngle = awayAngle + jink;
  agent.stateTimer = 0.65 + agent.rng() * 0.45;
  agent.isGliding = false;
  agent.targetAltitude = 0.78 + agent.rng() * 0.2;
  agent.landCooldown = Math.max(agent.landCooldown, 3.2 + agent.rng() * 3.5);

  const burstSpeed = agent.baseSpeed * (1.75 + agent.rng() * 0.45);
  agent.vx = lerp(agent.vx, Math.cos(agent.startleAngle) * burstSpeed, 0.55);
  agent.vy = lerp(agent.vy, Math.sin(agent.startleAngle) * burstSpeed, 0.55);
  if (Math.hypot(agent.vx, agent.vy) > 0.001) {
    agent.heading = Math.atan2(agent.vy, agent.vx);
  }
}

function checkCursorStartle(agent, context) {
  if (!context || (context.pointerActive ?? 0) < 0.2) {
    return false;
  }
  const aspect = MEADOW_CONFIG.aspect;
  const dist = Math.hypot(
    (agent.x - context.pointerX) * aspect,
    agent.y - context.pointerY
  );
  const threshold =
    agent.state === BUTTERFLY_STATES.LANDED
      ? CURSOR_LANDED_RADIUS
      : CURSOR_FLIGHT_RADIUS;

  if (dist >= threshold) {
    return false;
  }
  if (agent.state === BUTTERFLY_STATES.STARTLED && agent.stateTimer > 0.35) {
    return false;
  }

  triggerStartle(agent, context.pointerX, context.pointerY);
  return true;
}

function updateWings(agent, dt, rateMultiplier = 1.0) {
  if (agent.state === BUTTERFLY_STATES.LANDED) {
    agent.wingPhase += dt * agent.baskFreq * Math.PI;
    const pulse = 0.5 + 0.5 * Math.sin(agent.wingPhase);
    const rested = 0.22 + Math.pow(pulse, 1.45) * 0.68;
    agent.wingFold = lerp(agent.wingFold, rested, 1 - Math.exp(-dt * 4.5));
    return;
  }

  if (agent.state === BUTTERFLY_STATES.FLYING && agent.isGliding) {
    agent.wingFold = lerp(agent.wingFold, 0.87, 1 - Math.exp(-dt * 6.0));
    return;
  }

  const speedFactor = Math.hypot(agent.vx, agent.vy) / Math.max(0.01, agent.baseSpeed);
  const rate =
    agent.flapRate * rateMultiplier * clamp(0.85, 1.5, 0.90 + speedFactor * 0.22);
  agent.wingPhase += dt * rate;

  const wave = Math.sin(agent.wingPhase) * 0.5 + 0.5;
  agent.wingFold = clamp(0.14, 1.0, 0.14 + Math.pow(wave, 0.76) * 0.86);
}

function stepLandedState(agent, dt, context) {
  agent.vx = 0;
  agent.vy = 0;
  agent.altitude = lerp(agent.altitude, LANDED_ALTITUDE, 1 - Math.exp(-dt * 7.0));
  agent.bank = lerp(agent.bank, 0, 1 - Math.exp(-dt * 6.0));
  agent.stateTimer -= dt;

  if (agent.rng() < dt * 0.45) {
    agent.heading += (agent.rng() - 0.5) * 0.22;
  }

  updateWings(agent, dt);

  if (agent.stateTimer <= 0) {
    const next = pickNextTarget(agent, context.flowers);
    agent.targetX = next.x;
    agent.targetY = next.y;
    agent.state = BUTTERFLY_STATES.TAKING_OFF;
    agent.stateTimer = 0.55 + agent.rng() * 0.35;
    agent.isGliding = false;
    agent.targetAltitude = 0.56 + agent.rng() * 0.32;
    agent.landCooldown = 4.5 + agent.rng() * 6.5;
  }
}

function stepDescendingState(agent, dt) {
  const aspect = MEADOW_CONFIG.aspect;
  const dx = (agent.targetX - agent.x) * aspect;
  const dy = agent.targetY - agent.y;
  const dist = Math.hypot(dx, dy);

  const desiredAngle = Math.atan2(dy, dx);
  const angleDelta = wrapAngleDelta(desiredAngle - agent.heading);
  agent.heading += angleDelta * (1 - Math.exp(-dt * 4.0));
  agent.bank = lerp(agent.bank, clamp(-0.6, 0.6, angleDelta * 0.5), 1 - Math.exp(-dt * 5.0));

  const approachSpeed = clamp(0.014, agent.baseSpeed * 0.65, dist * 1.35);
  const currentSpeed = Math.hypot(agent.vx, agent.vy);
  const nextSpeed = lerp(currentSpeed, approachSpeed, 1 - Math.exp(-dt * 4.5));
  agent.vx = Math.cos(agent.heading) * nextSpeed;
  agent.vy = Math.sin(agent.heading) * nextSpeed;

  agent.x = clamp(BOUNDS_MIN, BOUNDS_MAX, agent.x + (agent.vx / aspect) * dt);
  agent.y = clamp(BOUNDS_MIN, BOUNDS_MAX, agent.y + agent.vy * dt);
  agent.altitude = lerp(agent.altitude, LANDED_ALTITUDE, 1 - Math.exp(-dt * 2.8));

  updateWings(agent, dt, 1.15);

  if (dist < 0.022 && agent.altitude < 0.11) {
    agent.state = BUTTERFLY_STATES.LANDED;
    agent.stateTimer = 2.4 + agent.rng() * 3.8;
    agent.vx = 0;
    agent.vy = 0;
    agent.altitude = LANDED_ALTITUDE;
    agent.wingPhase = agent.rng() * Math.PI * 2;
  }
}

function steerAirborne(agent, dt, elapsedTime, context) {
  const aspect = MEADOW_CONFIG.aspect;
  const dx = (agent.targetX - agent.x) * aspect;
  const dy = agent.targetY - agent.y;
  const distToTarget = Math.hypot(dx, dy);

  let desiredAngle;
  let desiredSpeed;
  let turnRate = agent.turnAgility;
  let flapBoost = 1.0;

  if (agent.state === BUTTERFLY_STATES.STARTLED) {
    agent.stateTimer -= dt;
    const jitter = Math.sin(elapsedTime * 11.0 + agent.seed * 30.0) * 0.35;
    desiredAngle = agent.startleAngle + jitter;
    desiredSpeed = agent.baseSpeed * (1.75 + 0.3 * Math.max(0, agent.stateTimer));
    turnRate = 5.2;
    flapBoost = 1.55;

    if (agent.stateTimer <= 0) {
      agent.state = BUTTERFLY_STATES.FLYING;
      const next = pickNextTarget(agent, context.flowers);
      agent.targetX = next.x;
      agent.targetY = next.y;
    }
  } else if (agent.state === BUTTERFLY_STATES.TAKING_OFF) {
    agent.stateTimer -= dt;
    desiredAngle = Math.atan2(dy, dx) + Math.sin(elapsedTime * 6.0 + agent.seed * 15.0) * 0.25;
    desiredSpeed = agent.baseSpeed * 1.15;
    turnRate = 3.6;
    flapBoost = 1.38;

    if (agent.stateTimer <= 0) {
      agent.state = BUTTERFLY_STATES.FLYING;
    }
  } else {
    agent.landCooldown -= dt;
    agent.cadenceTimer -= dt;
    if (agent.cadenceTimer <= 0) {
      agent.isGliding = !agent.isGliding;
      agent.cadenceTimer = agent.isGliding
        ? 0.28 + agent.rng() * 0.62
        : 0.65 + agent.rng() * 1.45;
      agent.targetAltitude = agent.isGliding
        ? 0.42 + agent.rng() * 0.28
        : 0.56 + agent.rng() * 0.36;
    }

    if (distToTarget < ARRIVAL_RADIUS) {
      if (agent.landCooldown <= 0 && agent.rng() < 0.68) {
        agent.state = BUTTERFLY_STATES.DESCENDING;
        return;
      }
      const next = pickNextTarget(agent, context.flowers);
      agent.targetX = next.x;
      agent.targetY = next.y;
    }

    agent.wanderPhase += dt * agent.wanderFreq;
    const meander =
      Math.sin(agent.wanderPhase) * 0.52 +
      Math.sin(agent.wanderPhase * 0.43 + agent.seed * 19.7) * 0.34 +
      Math.cos(elapsedTime * 0.31 + agent.seed * 27.3) * 0.18;

    desiredAngle = Math.atan2(dy, dx) + meander;
    const paceWave = 0.72 + 0.46 * (0.5 + 0.5 * Math.sin(elapsedTime * agent.speedFreq + agent.seed * 14.0));
    desiredSpeed = agent.baseSpeed * paceWave;
    desiredSpeed *= agent.isGliding ? 0.88 : 1.0 + (1.0 - agent.wingFold) * 0.16;
    turnRate = agent.isGliding ? agent.turnAgility * 0.75 : agent.turnAgility;
  }

  const edgeMargin = 0.06;
  const nearBorder =
    agent.x < BOUNDS_MIN + edgeMargin ||
    agent.x > BOUNDS_MAX - edgeMargin ||
    agent.y < BOUNDS_MIN + edgeMargin ||
    agent.y > BOUNDS_MAX - edgeMargin;

  if (nearBorder) {
    const inwardAngle = Math.atan2(0.5 - agent.y, (0.5 - agent.x) * aspect);
    desiredAngle = desiredAngle + wrapAngleDelta(inwardAngle - desiredAngle) * 0.65;
    turnRate = Math.max(turnRate, 4.2);
  }

  const angleDelta = wrapAngleDelta(desiredAngle - agent.heading);
  agent.heading += angleDelta * (1 - Math.exp(-dt * turnRate));
  agent.bank = lerp(agent.bank, clamp(-1, 1, angleDelta * 0.9), 1 - Math.exp(-dt * 5.5));

  const currentSpeed = Math.hypot(agent.vx, agent.vy);
  const nextSpeed = lerp(currentSpeed, desiredSpeed, 1 - Math.exp(-dt * 3.8));
  agent.vx = Math.cos(agent.heading) * nextSpeed;
  agent.vy = Math.sin(agent.heading) * nextSpeed;

  agent.x = clamp(BOUNDS_MIN, BOUNDS_MAX, agent.x + (agent.vx / aspect) * dt);
  agent.y = clamp(BOUNDS_MIN, BOUNDS_MAX, agent.y + agent.vy * dt);

  if (agent.x <= BOUNDS_MIN || agent.x >= BOUNDS_MAX) {
    agent.targetX = 0.25 + agent.rng() * 0.5;
    agent.startleAngle = Math.atan2(0.5 - agent.y, (0.5 - agent.x) * aspect);
  }
  if (agent.y <= BOUNDS_MIN || agent.y >= BOUNDS_MAX) {
    agent.targetY = 0.25 + agent.rng() * 0.5;
    agent.startleAngle = Math.atan2(0.5 - agent.y, (0.5 - agent.x) * aspect);
  }

  updateWings(agent, dt, flapBoost);

  const bob = agent.isGliding ? 0 : Math.cos(agent.wingPhase) * 0.036;
  agent.altitude = clamp(
    0.26,
    1.0,
    lerp(agent.altitude, agent.targetAltitude, 1 - Math.exp(-dt * 2.5)) + bob * dt * 6
  );
}

function stepButterflyAgent(agent, dt, elapsedTime, context) {
  checkCursorStartle(agent, context);

  if (agent.state === BUTTERFLY_STATES.LANDED) {
    stepLandedState(agent, dt, context);
    return;
  }
  if (agent.state === BUTTERFLY_STATES.DESCENDING) {
    stepDescendingState(agent, dt);
    return;
  }
  steerAirborne(agent, dt, elapsedTime, context);
}

export function createButterflyFlock(
  count = MEADOW_CONFIG.butterflyCount,
  rng = Math.random
) {
  const safeCount = clamp(1, 6, count);
  const assignedSpecies = shuffledSpeciesIds(safeCount, rng);
  const agents = assignedSpecies.map((speciesId, index) =>
    createButterflyAgent(index, speciesId, rng)
  );

  function update(dt, elapsedTime, context = {}) {
    const safeDt = clamp(0, 0.05, dt);
    if (safeDt <= 0) {
      return;
    }
    for (let i = 0; i < agents.length; i += 1) {
      stepButterflyAgent(agents[i], safeDt, elapsedTime, context);
    }
  }

  return {
    agents,
    update,
  };
}

export function createButterflyPool(
  gl,
  count = MEADOW_CONFIG.butterflyCount,
  rng = Math.random
) {
  const flock = createButterflyFlock(count, rng);
  // Slots 0..N-1 hold ground shadows and N..2N-1 hold butterflies so painter's order stays depth-free.
  const instanceCount = flock.agents.length * 2;

  const quadPos = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  const quadIdx = new Uint16Array([0, 1, 2, 2, 1, 3]);

  const posData = new Float32Array(instanceCount * 2);
  const poseData = new Float32Array(instanceCount * 4);
  const styleData = new Float32Array(instanceCount * 4);

  const geometry = new Geometry(gl, {
    position: { size: 2, data: quadPos },
    index: { data: quadIdx },
    aPos: { instanced: 1, size: 2, data: posData, usage: gl.DYNAMIC_DRAW },
    aPose: { instanced: 1, size: 4, data: poseData, usage: gl.DYNAMIC_DRAW },
    aStyle: { instanced: 1, size: 4, data: styleData, usage: gl.DYNAMIC_DRAW },
  });
  geometry.setInstancedCount(instanceCount);

  function writeInstance(slot, agent, isShadow) {
    posData[slot * 2] = agent.x;
    posData[slot * 2 + 1] = agent.y;

    poseData[slot * 4] = agent.heading;
    poseData[slot * 4 + 1] = agent.size;
    poseData[slot * 4 + 2] = agent.wingFold;
    poseData[slot * 4 + 3] = agent.altitude;

    styleData[slot * 4] = agent.speciesId;
    styleData[slot * 4 + 1] = agent.bank;
    styleData[slot * 4 + 2] = isShadow ? 1.0 : 0.0;
    styleData[slot * 4 + 3] = agent.seed;
  }

  function syncGpuBuffers() {
    const total = flock.agents.length;
    for (let i = 0; i < total; i += 1) {
      writeInstance(i, flock.agents[i], true);
      writeInstance(total + i, flock.agents[i], false);
    }

    geometry.attributes.aPos.needsUpdate = true;
    geometry.attributes.aPose.needsUpdate = true;
    geometry.attributes.aStyle.needsUpdate = true;
  }

  function update(dt, elapsedTime, context) {
    flock.update(dt, elapsedTime, context);
    syncGpuBuffers();
  }

  syncGpuBuffers();

  return {
    geometry,
    agents: flock.agents,
    update,
  };
}

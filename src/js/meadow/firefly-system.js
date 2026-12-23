import { Geometry } from "ogl";
import { MEADOW_CONFIG } from "@/js/config/garden-config.js";
import { clamp, lerp } from "@/js/utils/math.js";

const DEFAULT_FIREFLY_COUNT = 26;
const BOUNDS_MIN = 0.05;
const BOUNDS_MAX = 0.95;

function createFireflyAgent(rng) {
  const angle = rng() * Math.PI * 2;
  const speed = 0.018 + rng() * 0.024;
  return {
    x: 0.08 + rng() * 0.84,
    y: 0.08 + rng() * 0.84,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    heading: angle,
    baseSpeed: speed,
    wanderPhase: rng() * Math.PI * 2,
    wanderFreq: 0.45 + rng() * 0.55,
    pulsePhase: rng() * Math.PI * 2,
    pulseFreq: 0.85 + rng() * 0.95,
    size: 0.018 + rng() * 0.015,
    warmth: rng(),
    glow: 0,
    rng,
  };
}

function stepFirefly(agent, dt, context) {
  const aspect = MEADOW_CONFIG.aspect;
  agent.wanderPhase += dt * agent.wanderFreq;
  const steer =
    Math.sin(agent.wanderPhase) * 0.9 +
    Math.cos(agent.wanderPhase * 0.41 + agent.warmth * 14) * 0.55;

  agent.heading += steer * dt;

  if (context.pointerActive > 0.2) {
    const dx = (agent.x - context.pointerX) * aspect;
    const dy = agent.y - context.pointerY;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.14 && dist > 0.0005) {
      const away = Math.atan2(dy, dx);
      agent.heading = lerp(agent.heading, away, 1 - Math.exp(-dt * 4.0));
    }
  }

  const nearEdge =
    agent.x < 0.12 || agent.x > 0.88 || agent.y < 0.12 || agent.y > 0.88;
  if (nearEdge) {
    const toCenter = Math.atan2(0.5 - agent.y, (0.5 - agent.x) * aspect);
    let delta = toCenter - agent.heading;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    agent.heading += delta * (1 - Math.exp(-dt * 2.2));
  }

  const targetVx = Math.cos(agent.heading) * agent.baseSpeed;
  const targetVy = Math.sin(agent.heading) * agent.baseSpeed;
  const smooth = 1 - Math.exp(-dt * 2.5);
  agent.vx = lerp(agent.vx, targetVx, smooth);
  agent.vy = lerp(agent.vy, targetVy, smooth);

  agent.x = clamp(BOUNDS_MIN, BOUNDS_MAX, agent.x + (agent.vx / aspect) * dt);
  agent.y = clamp(BOUNDS_MIN, BOUNDS_MAX, agent.y + agent.vy * dt);

  agent.pulsePhase += dt * agent.pulseFreq;
  const rawWave = 0.5 + 0.5 * Math.sin(agent.pulsePhase);
  agent.glow = 0.08 + Math.pow(rawWave, 3.2) * 0.92;
}

export function createFireflySwarm(count = DEFAULT_FIREFLY_COUNT, rng = Math.random) {
  const safeCount = clamp(1, 64, count);
  const agents = [];
  for (let i = 0; i < safeCount; i += 1) {
    agents.push(createFireflyAgent(rng));
  }

  function update(dt, context = {}) {
    const safeDt = clamp(0, 0.05, dt);
    if (safeDt <= 0) {
      return;
    }
    for (let i = 0; i < agents.length; i += 1) {
      stepFirefly(agents[i], safeDt, context);
    }
  }

  return {
    agents,
    update,
  };
}

export function createFireflyPool(gl, count = DEFAULT_FIREFLY_COUNT, rng = Math.random) {
  const swarm = createFireflySwarm(count, rng);
  const total = swarm.agents.length;

  const quadPos = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
  const quadIdx = new Uint16Array([0, 1, 2, 2, 1, 3]);

  const posData = new Float32Array(total * 2);
  const metaData = new Float32Array(total * 4);

  const geometry = new Geometry(gl, {
    position: { size: 2, data: quadPos },
    index: { data: quadIdx },
    aPos: { instanced: 1, size: 2, data: posData, usage: gl.DYNAMIC_DRAW },
    aMeta: { instanced: 1, size: 4, data: metaData, usage: gl.DYNAMIC_DRAW },
  });
  geometry.setInstancedCount(0);

  function syncGpuBuffers(intensity) {
    if (intensity <= 0.005) {
      geometry.setInstancedCount(0);
      return;
    }

    const activeCount = Math.max(1, Math.round(total * clamp(0.15, 1, intensity)));
    for (let i = 0; i < activeCount; i += 1) {
      const agent = swarm.agents[i];
      posData[i * 2] = agent.x;
      posData[i * 2 + 1] = agent.y;
      metaData[i * 4] = agent.size;
      metaData[i * 4 + 1] = agent.glow * intensity;
      metaData[i * 4 + 2] = agent.warmth;
      metaData[i * 4 + 3] = agent.pulsePhase;
    }

    geometry.attributes.aPos.needsUpdate = true;
    geometry.attributes.aMeta.needsUpdate = true;
    geometry.setInstancedCount(activeCount);
  }

  function update(dt, intensity, context) {
    if (intensity > 0.005) {
      swarm.update(dt, context);
    }
    syncGpuBuffers(intensity);
  }

  return {
    geometry,
    agents: swarm.agents,
    update,
  };
}

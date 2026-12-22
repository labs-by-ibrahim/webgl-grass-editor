import { describe, expect, test } from "bun:test";
import {
  BUTTERFLY_SPECIES,
  BUTTERFLY_STATES,
  createButterflyFlock,
} from "@/js/meadow/butterfly-system.js";

function createTestRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

describe("createButterflyFlock", () => {
  test("assigns 3 distinct real-world species and varies selection across loads", () => {
    const validIds = new Set(BUTTERFLY_SPECIES.map((s) => s.id));
    const observedLayouts = new Set();

    for (let run = 1; run <= 12; run += 1) {
      const flock = createButterflyFlock(3, createTestRng(run * 991));
      const ids = flock.agents.map((a) => a.speciesId);

      expect(ids).toHaveLength(3);
      expect(new Set(ids).size).toBe(3);
      for (const id of ids) {
        expect(validIds.has(id)).toBe(true);
      }
      observedLayouts.add(ids.join(","));
    }

    expect(observedLayouts.size).toBeGreaterThan(2);
  });

  test("flies independently with staggered wing phases, speeds, and curved bounded trajectories", () => {
    const flock = createButterflyFlock(3, createTestRng(4207));
    const dt = 1 / 60;
    let elapsed = 0;

    const minFold = [Infinity, Infinity, Infinity];
    const maxFold = [0, 0, 0];
    const maxSpeed = [0, 0, 0];

    for (let frame = 0; frame < 480; frame += 1) {
      const prev = flock.agents.map((a) => ({ x: a.x, y: a.y }));
      elapsed += dt;
      flock.update(dt, elapsed, { pointerActive: 0, flowers: [] });

      flock.agents.forEach((agent, idx) => {
        expect(agent.x).toBeGreaterThanOrEqual(0.07);
        expect(agent.x).toBeLessThanOrEqual(0.93);
        expect(agent.y).toBeGreaterThanOrEqual(0.07);
        expect(agent.y).toBeLessThanOrEqual(0.93);

        const stepDist = Math.hypot(agent.x - prev[idx].x, agent.y - prev[idx].y);
        expect(stepDist).toBeLessThan(0.02);

        minFold[idx] = Math.min(minFold[idx], agent.wingFold);
        maxFold[idx] = Math.max(maxFold[idx], agent.wingFold);
        maxSpeed[idx] = Math.max(maxSpeed[idx], Math.hypot(agent.vx, agent.vy));
      });
    }

    for (let i = 0; i < 3; i += 1) {
      expect(maxFold[i] - minFold[i]).toBeGreaterThan(0.4);
      expect(maxSpeed[i]).toBeGreaterThan(0.04);
    }

    const phases = flock.agents.map((a) => Number((a.wingPhase % (Math.PI * 2)).toFixed(2)));
    expect(new Set(phases).size).toBeGreaterThan(1);
  });

  test("occasionally lands on grass or flowers, pauses with gentle basking wings, and takes off again", () => {
    const flock = createButterflyFlock(3, createTestRng(1337));
    const dt = 1 / 60;
    let elapsed = 0;

    const sawLanded = new Set();
    const sawTakeoffAfterLand = new Set();
    const flowers = [
      { x: 0.35, y: 0.55 },
      { x: 0.65, y: 0.45 },
    ];

    for (let frame = 0; frame < 1400; frame += 1) {
      elapsed += dt;
      flock.update(dt, elapsed, { pointerActive: 0, flowers });

      for (const agent of flock.agents) {
        if (agent.state === BUTTERFLY_STATES.LANDED) {
          sawLanded.add(agent.id);
          expect(agent.vx).toBe(0);
          expect(agent.vy).toBe(0);
          expect(agent.altitude).toBeLessThan(0.1);
        } else if (
          sawLanded.has(agent.id) &&
          (agent.state === BUTTERFLY_STATES.TAKING_OFF ||
            agent.state === BUTTERFLY_STATES.FLYING)
        ) {
          sawTakeoffAfterLand.add(agent.id);
        }
      }
    }

    expect(sawLanded.size).toBeGreaterThan(0);
    expect(sawTakeoffAfterLand.size).toBeGreaterThan(0);
  });

  test("scatters away when cursor approaches a flying or landed butterfly", () => {
    const flock = createButterflyFlock(3, createTestRng(777));
    const landed = flock.agents[0];
    landed.state = BUTTERFLY_STATES.LANDED;
    landed.x = 0.5;
    landed.y = 0.5;
    landed.vx = 0;
    landed.vy = 0;
    landed.altitude = 0.04;

    flock.update(1 / 60, 1.0, {
      pointerActive: 1,
      pointerX: 0.48,
      pointerY: 0.5,
      flowers: [],
    });

    expect(landed.state).toBe(BUTTERFLY_STATES.STARTLED);
    expect(Math.hypot(landed.vx, landed.vy)).toBeGreaterThan(0.05);
  });

  test("always orients butterfly head directly along its velocity vector without backward or sideways flight", () => {
    const flock = createButterflyFlock(3, createTestRng(9091));
    const dt = 1 / 60;
    let elapsed = 0;

    for (let frame = 0; frame < 600; frame += 1) {
      const prev = flock.agents.map((a) => ({ x: a.x, y: a.y }));
      elapsed += dt;
      const pointerActive = frame === 180 ? 1 : 0;
      flock.update(dt, elapsed, {
        pointerActive,
        pointerX: flock.agents[0].x - 0.03,
        pointerY: flock.agents[0].y,
        flowers: [{ x: 0.4, y: 0.6 }],
      });

      flock.agents.forEach((agent, idx) => {
        const speed = Math.hypot(agent.vx, agent.vy);
        if (speed < 0.005) {
          return;
        }
        const headX = Math.cos(agent.heading);
        const headY = Math.sin(agent.heading);
        const velDot = (headX * agent.vx + headY * agent.vy) / speed;
        expect(velDot).toBeGreaterThan(0.999);

        const moveX = (agent.x - prev[idx].x) * (4 / 3);
        const moveY = agent.y - prev[idx].y;
        const moveLen = Math.hypot(moveX, moveY);
        if (moveLen > 0.0002 && agent.x > 0.071 && agent.x < 0.929 && agent.y > 0.071 && agent.y < 0.929) {
          const moveDot = (headX * moveX + headY * moveY) / moveLen;
          expect(moveDot).toBeGreaterThan(0.99);
        }
      });
    }
  });
});

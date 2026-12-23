import { Mesh, Program, Renderer, Texture, Transform, Vec2, Vec3 } from "ogl";
import {
  MEADOW_CONFIG,
  TOOLS,
  resolveSpeciesId,
} from "@/js/config/garden-config.js";
import { createMoodBlender } from "@/js/config/light-moods.js";
import { createGroundGeometry } from "@/js/meadow/ground-geometry.js";
import { createGrassGeometry } from "@/js/meadow/grass-geometry.js";
import { createFlowerPool } from "@/js/meadow/flower-geometry.js";
import { createPetalPool } from "@/js/meadow/petal-geometry.js";
import { createButterflyPool } from "@/js/meadow/butterfly-system.js";
import { createFireflyPool } from "@/js/meadow/firefly-system.js";
import { createRainPool } from "@/js/meadow/rain-system.js";
import { createMaskManager } from "@/js/meadow/mask-canvas.js";
import { clamp, lerp } from "@/js/utils/math.js";

import groundVert from "@/js/shaders/ground.vert";
import groundFrag from "@/js/shaders/ground.frag";
import grassVert from "@/js/shaders/grass.vert";
import grassFrag from "@/js/shaders/grass.frag";
import flowerVert from "@/js/shaders/flower.vert";
import flowerFrag from "@/js/shaders/flower.frag";
import petalVert from "@/js/shaders/petal.vert";
import petalFrag from "@/js/shaders/petal.frag";
import butterflyVert from "@/js/shaders/butterfly.vert";
import butterflyFrag from "@/js/shaders/butterfly.frag";
import fireflyVert from "@/js/shaders/firefly.vert";
import fireflyFrag from "@/js/shaders/firefly.frag";
import rainVert from "@/js/shaders/rain.vert";
import rainFrag from "@/js/shaders/rain.frag";

const DEFAULT_TEXT_BLOOM_SWEEP = 0.24;

function createAlphaProgram(gl, { vertex, fragment, uniforms }) {
  return new Program(gl, {
    vertex,
    fragment,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    cullFace: false,
  });
}

export class MeadowScene {
  constructor(canvas, gardenState, { soundscape = null } = {}) {
    this.canvas = canvas;
    this.stage = canvas.parentElement || canvas;
    this.gardenState = gardenState;
    this.soundscape = soundscape;

    const initialSize = this.measureStage();

    this.renderer = new Renderer({
      canvas,
      width: initialSize.width,
      height: initialSize.height,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      alpha: true,
      depth: false,
      antialias: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });

    this.gl = this.renderer.gl;
    this.gl.clearColor(0, 0, 0, 0);
    this.scene = new Transform();

    this.maskManager = createMaskManager();
    this.cutMaskTexture = new Texture(this.gl, {
      image: this.maskManager.cutCanvas,
      generateMipmaps: false,
      minFilter: this.gl.LINEAR,
      magFilter: this.gl.LINEAR,
      wrapS: this.gl.CLAMP_TO_EDGE,
      wrapT: this.gl.CLAMP_TO_EDGE,
      flipY: true,
    });

    this.elapsedTime = 0;
    this.lastFrameTime = performance.now();
    this.lastPetalBrushTime = 0;
    this.isDrawing = false;
    this.isReadOnly = false;
    this.activePointerId = null;
    this.textRevealProgress = 1;
    this.textBloomSweep = DEFAULT_TEXT_BLOOM_SWEEP;

    this.pointerTarget = new Vec2(0.5, 0.5);
    this.pointerSmooth = new Vec2(0.5, 0.5);
    this.pointerVel = new Vec2(0, 0);
    this.pointerActiveTarget = 0;
    this.pointerActive = 0;
    this.rainListeners = new Set();
    this.lastNotifiedRaining = false;

    this.rainPool = createRainPool(this.gl);
    this.moodBlender = createMoodBlender(this.gardenState.getSnapshot().lightMood);
    const initialMood = this.moodBlender.getValues();

    this.sharedUniforms = {
      uTime: { value: 0 },
      uAspect: { value: MEADOW_CONFIG.aspect },
      uMargin: { value: MEADOW_CONFIG.edgeMargin },
      uCutMask: { value: this.cutMaskTexture },
      uMaskTexel: {
        value: new Vec2(1 / this.maskManager.width, 1 / this.maskManager.height),
      },
      uPointer: { value: this.pointerSmooth },
      uPointerVel: { value: this.pointerVel },
      uPointerActive: { value: 0 },
      uCutScale: { value: 1 },
      uWetness: { value: 0 },
      uRainIntensity: { value: 0 },
      uRainImpacts: { value: this.rainPool.impacts },
      uCanopyAngle: { value: new Vec2(...initialMood.canopyAngle) },
      uCanopyStretch: { value: initialMood.canopyStretch },
      uSunTint: { value: new Vec3(...initialMood.sunTint) },
      uShadowTint: { value: new Vec3(...initialMood.shadowTint) },
      uSheenColor: { value: new Vec3(...initialMood.sheenColor) },
      uSheenGain: { value: initialMood.sheenGain },
      uDewStrength: { value: initialMood.dewStrength },
      uButterflyAlpha: { value: initialMood.butterflyAlpha },
      uFlowerLightRange: {
        value: new Vec2(initialMood.flowerLightMin, initialMood.flowerLightMax),
      },
    };

    this.buildLayers();
    this.bindEvents();
    this.resize();
    this.syncFromState(this.gardenState.getSnapshot(), "init");

    this.unsubscribe = this.gardenState.subscribe((snapshot, reason) => {
      this.syncFromState(snapshot, reason);
    });

    this.rafId = requestAnimationFrame(this.renderFrame);
  }

  buildLayers() {
    const gl = this.gl;

    const groundGeometry = createGroundGeometry(gl);
    const groundProgram = createAlphaProgram(gl, {
      vertex: groundVert,
      fragment: groundFrag,
      uniforms: this.sharedUniforms,
    });
    this.groundMesh = new Mesh(gl, {
      geometry: groundGeometry,
      program: groundProgram,
      frustumCulled: false,
      renderOrder: 0,
    });
    this.groundMesh.setParent(this.scene);

    const grassGeometry = createGrassGeometry(gl);
    const grassProgram = createAlphaProgram(gl, {
      vertex: grassVert,
      fragment: grassFrag,
      uniforms: this.sharedUniforms,
    });
    this.grassMesh = new Mesh(gl, {
      geometry: grassGeometry,
      program: grassProgram,
      frustumCulled: false,
      renderOrder: 1,
    });
    this.grassMesh.setParent(this.scene);

    this.flowerPool = createFlowerPool(gl);
    const flowerProgram = createAlphaProgram(gl, {
      vertex: flowerVert,
      fragment: flowerFrag,
      uniforms: this.sharedUniforms,
    });
    this.flowerMesh = new Mesh(gl, {
      geometry: this.flowerPool.geometry,
      program: flowerProgram,
      frustumCulled: false,
      renderOrder: 2,
    });
    this.flowerMesh.setParent(this.scene);

    this.petalPool = createPetalPool(gl);
    const petalProgram = createAlphaProgram(gl, {
      vertex: petalVert,
      fragment: petalFrag,
      uniforms: this.sharedUniforms,
    });
    this.petalMesh = new Mesh(gl, {
      geometry: this.petalPool.geometry,
      program: petalProgram,
      frustumCulled: false,
      renderOrder: 3,
    });
    this.petalMesh.setParent(this.scene);

    this.butterflyPool = createButterflyPool(gl, MEADOW_CONFIG.butterflyCount);
    const butterflyProgram = createAlphaProgram(gl, {
      vertex: butterflyVert,
      fragment: butterflyFrag,
      uniforms: this.sharedUniforms,
    });
    this.butterflyMesh = new Mesh(gl, {
      geometry: this.butterflyPool.geometry,
      program: butterflyProgram,
      frustumCulled: false,
      renderOrder: 4,
    });
    this.butterflyMesh.setParent(this.scene);

    this.fireflyPool = createFireflyPool(gl);
    const fireflyProgram = createAlphaProgram(gl, {
      vertex: fireflyVert,
      fragment: fireflyFrag,
      uniforms: this.sharedUniforms,
    });
    this.fireflyMesh = new Mesh(gl, {
      geometry: this.fireflyPool.geometry,
      program: fireflyProgram,
      frustumCulled: false,
      renderOrder: 5,
    });
    this.fireflyMesh.setParent(this.scene);

    const rainProgram = createAlphaProgram(gl, {
      vertex: rainVert,
      fragment: rainFrag,
      uniforms: this.sharedUniforms,
    });
    this.rainMesh = new Mesh(gl, {
      geometry: this.rainPool.geometry,
      program: rainProgram,
      frustumCulled: false,
      renderOrder: 6,
    });
    this.rainMesh.setParent(this.scene);
  }

  bindEvents() {
    this.handleResize = () => this.resize();
    this.handlePointerDown = (event) => this.onPointerDown(event);
    this.handlePointerMove = (event) => this.onPointerMove(event);
    this.handlePointerUp = (event) => this.onPointerUp(event);
    this.handlePointerLeave = () => this.onPointerLeave();

    window.addEventListener("resize", this.handleResize);
    this.canvas.addEventListener("pointerdown", this.handlePointerDown);
    window.addEventListener("pointermove", this.handlePointerMove);
    window.addEventListener("pointerup", this.handlePointerUp);
    window.addEventListener("pointercancel", this.handlePointerUp);
    this.canvas.addEventListener("pointerleave", this.handlePointerLeave);
  }

  measureStage() {
    const rect = this.stage.getBoundingClientRect();
    return {
      width: Math.max(1, Math.round(rect.width)),
      height: Math.max(1, Math.round(rect.height)),
    };
  }

  resize() {
    const { width, height } = this.measureStage();
    this.renderer.setSize(width, height);
    this.sharedUniforms.uAspect.value = width / height;
  }

  screenToMeadowUv(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const rawX = (clientX - rect.left) / rect.width;
    const rawY = 1 - (clientY - rect.top) / rect.height;
    const margin = MEADOW_CONFIG.edgeMargin;
    const span = 1 - margin * 2;
    const u = (rawX - margin) / span;
    const v = (rawY - margin) / span;
    return {
      u: clamp(0, 1, u),
      v: clamp(0, 1, v),
      isInside: u >= -0.02 && u <= 1.02 && v >= -0.02 && v <= 1.02,
    };
  }

  setReadOnly(enabled) {
    this.isReadOnly = Boolean(enabled);
    this.canvas.classList.toggle("is-readonly", this.isReadOnly);
    if (this.isReadOnly && this.isDrawing) {
      this.isDrawing = false;
      this.activePointerId = null;
      this.gardenState.finishStroke();
    }
  }

  snapLightMood(moodKey) {
    this.moodBlender.snapToMood(moodKey);
    this.applyMoodUniforms(this.moodBlender.getValues());
  }

  setTextRevealProgress(progress) {
    const clamped = clamp(0, 1, progress);
    if (clamped === this.textRevealProgress) {
      return;
    }
    this.textRevealProgress = clamped;
    const snapshot = this.gardenState.getSnapshot();
    if (snapshot.text.trim() && snapshot.textStyle === TOOLS.CUT) {
      this.maskManager.redrawCutMask(snapshot, this.textRevealProgress);
      this.cutMaskTexture.image = this.maskManager.cutCanvas;
      this.cutMaskTexture.needsUpdate = true;
    }
  }

  setTextBloomSweep(seconds) {
    this.textBloomSweep =
      typeof seconds === "number" && seconds >= 0
        ? seconds
        : DEFAULT_TEXT_BLOOM_SWEEP;
  }

  emitWordCarveParticles(progress) {
    const u = 0.12 + 0.76 * clamp(0, 1, progress);
    const v = 0.44 + Math.random() * 0.12;
    this.petalPool.spawnGrassClippings(u, v, this.elapsedTime, 2);
    if (this.soundscape) {
      this.soundscape.playCutRustle();
    }
  }

  onPointerDown(event) {
    if (this.isReadOnly || event.button !== 0) {
      return;
    }
    const coords = this.screenToMeadowUv(event.clientX, event.clientY);
    if (!coords.isInside) {
      return;
    }

    this.isDrawing = true;
    this.activePointerId = event.pointerId;
    this.pointerTarget.set(coords.u, coords.v);
    this.pointerActiveTarget = 1;

    if (this.canvas.setPointerCapture) {
      try {
        this.canvas.setPointerCapture(event.pointerId);
      } catch (error) {
        console.warn("Pointer capture unavailable for input event:", error?.message || error);
      }
    }

    const stroke = this.gardenState.startStroke(coords.u, coords.v);
    this.emitDrawParticles(coords.u, coords.v, stroke);
  }

  onPointerMove(event) {
    const coords = this.screenToMeadowUv(event.clientX, event.clientY);
    const overCanvas =
      event.target === this.canvas || this.isDrawing;

    if (!overCanvas) {
      return;
    }

    this.pointerTarget.set(coords.u, coords.v);
    this.pointerActiveTarget = coords.isInside || this.isDrawing ? 1 : 0;

    if (this.isDrawing && event.pointerId === this.activePointerId) {
      const moved = this.gardenState.appendStrokePoint(coords.u, coords.v);
      if (moved) {
        this.emitDrawParticles(coords.u, coords.v, moved.stroke);
      }
      return;
    }

    if (coords.isInside && this.elapsedTime - this.lastPetalBrushTime > 0.22) {
      const nearby = this.flowerPool.findNearbyFlower(coords.u, coords.v);
      if (nearby) {
        this.petalPool.spawnPetalBurst(
          nearby.x,
          nearby.y,
          nearby.speciesId,
          this.elapsedTime,
          1
        );
        this.lastPetalBrushTime = this.elapsedTime;
      }
    }
  }

  onPointerUp(event) {
    if (!this.isDrawing || event.pointerId !== this.activePointerId) {
      return;
    }
    this.isDrawing = false;
    this.activePointerId = null;
    this.gardenState.finishStroke();
  }

  onPointerLeave() {
    if (!this.isDrawing) {
      this.pointerActiveTarget = 0;
    }
  }

  emitDrawParticles(u, v, stroke) {
    if (stroke.type === TOOLS.CUT) {
      this.petalPool.spawnGrassClippings(u, v, this.elapsedTime, 3);
      if (this.soundscape) {
        this.soundscape.playCutRustle();
      }
      return;
    }
    const speciesId = resolveSpeciesId(stroke.species, Math.random());
    this.petalPool.spawnPetalBurst(u, v, speciesId, this.elapsedTime, 2);
    if (this.soundscape) {
      this.soundscape.playBloomPluck(v, speciesId);
    }
  }

  scatterFlowerList(items, limit = 36) {
    if (!items || items.length === 0) {
      return;
    }
    const step = Math.max(1, Math.floor(items.length / limit));
    for (let i = 0; i < items.length; i += step) {
      const item = items[i];
      this.petalPool.spawnPetalBurst(
        item.x,
        item.y,
        item.speciesId,
        this.elapsedTime,
        1
      );
    }
  }

  toggleRainShower() {
    if (this.rainPool.getState().isRaining) {
      this.rainPool.stopShower();
      this.notifyRainListeners(false);
      return false;
    }
    this.rainPool.triggerShower();
    this.notifyRainListeners(true);
    return true;
  }

  subscribeRainState(listener) {
    this.rainListeners.add(listener);
    listener(this.rainPool.getState().isRaining);
    return () => this.rainListeners.delete(listener);
  }

  notifyRainListeners(isRaining) {
    if (this.lastNotifiedRaining === isRaining) {
      return;
    }
    this.lastNotifiedRaining = isRaining;
    for (const listener of this.rainListeners) {
      listener(isRaining);
    }
  }

  applyMoodUniforms(mood) {
    this.sharedUniforms.uCanopyAngle.value.set(mood.canopyAngle[0], mood.canopyAngle[1]);
    this.sharedUniforms.uCanopyStretch.value = mood.canopyStretch;
    this.sharedUniforms.uSunTint.value.set(mood.sunTint[0], mood.sunTint[1], mood.sunTint[2]);
    this.sharedUniforms.uShadowTint.value.set(
      mood.shadowTint[0],
      mood.shadowTint[1],
      mood.shadowTint[2]
    );
    this.sharedUniforms.uSheenColor.value.set(
      mood.sheenColor[0],
      mood.sheenColor[1],
      mood.sheenColor[2]
    );
    this.sharedUniforms.uSheenGain.value = mood.sheenGain;
    this.sharedUniforms.uDewStrength.value = mood.dewStrength;
    this.sharedUniforms.uButterflyAlpha.value = mood.butterflyAlpha;
    this.sharedUniforms.uFlowerLightRange.value.set(
      mood.flowerLightMin,
      mood.flowerLightMax
    );
  }

  syncFromState(snapshot, reason) {
    if (reason === "init" || reason === "restore") {
      this.moodBlender.snapToMood(snapshot.lightMood);
      this.applyMoodUniforms(this.moodBlender.getValues());
    } else if (reason === "mood") {
      this.moodBlender.setTargetMood(snapshot.lightMood);
    }

    if (reason === "stroke-start" || reason === "text" || reason === "restore") {
      this.rainPool.resetCutScale();
      this.sharedUniforms.uCutScale.value = 1;
    }

    const needsCutMaskUpdate =
      reason === "init" ||
      reason === "restore" ||
      reason === "text" ||
      reason === "undo" ||
      reason === "clear" ||
      reason === "regrow" ||
      reason === "stroke-start" ||
      reason === "stroke-move";

    if (needsCutMaskUpdate) {
      this.maskManager.redrawCutMask(snapshot, this.textRevealProgress);
      this.cutMaskTexture.image = this.maskManager.cutCanvas;
      this.cutMaskTexture.needsUpdate = true;
    }

    if (
      reason === "init" ||
      reason === "restore" ||
      reason === "text" ||
      reason === "clear"
    ) {
      if (snapshot.text.trim() && snapshot.textStyle === TOOLS.FLOWERS) {
        const sampled = this.maskManager.sampleFlowerTextPositions(snapshot.text);
        const created = this.flowerPool.setTextFlowers(
          sampled,
          snapshot.textSpecies,
          this.elapsedTime,
          this.textBloomSweep
        );
        if (reason === "text") {
          this.scatterFlowerList(created, 24);
          if (this.soundscape && created.length > 0) {
            this.soundscape.playWordBloom(created[0].speciesId);
          }
        }
      } else {
        const cleared = this.flowerPool.clearTextFlowers();
        this.scatterFlowerList(cleared, 28);
      }
    }

    const removedStrokeFlowers = this.flowerPool.syncStrokeFlowers(
      snapshot.strokes,
      this.elapsedTime
    );
    if (removedStrokeFlowers.length > 0) {
      this.scatterFlowerList(removedStrokeFlowers, 26);
    }
  }

  capturePicture() {
    this.renderer.render({ scene: this.scene, sort: false });

    const srcWidth = this.canvas.width;
    const srcHeight = this.canvas.height;
    const padX = Math.round(srcWidth * 0.14);
    const padY = Math.round(srcHeight * 0.14);

    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = srcWidth + padX * 2;
    exportCanvas.height = srcHeight + padY * 2;

    const ctx = exportCanvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    ctx.drawImage(this.canvas, padX, padY);

    return exportCanvas.toDataURL("image/png");
  }

  renderFrame = (nowMs) => {
    const dt = Math.min((nowMs - this.lastFrameTime) / 1000, 0.05);
    this.lastFrameTime = nowMs;
    this.elapsedTime += dt;

    const prevX = this.pointerSmooth.x;
    const prevY = this.pointerSmooth.y;
    const follow = 1 - Math.exp(-dt * 14);
    this.pointerSmooth.x = lerp(this.pointerSmooth.x, this.pointerTarget.x, follow);
    this.pointerSmooth.y = lerp(this.pointerSmooth.y, this.pointerTarget.y, follow);

    const velDecay = Math.exp(-dt * 10);
    this.pointerVel.x = lerp(
      this.pointerVel.x * velDecay,
      clamp(-0.6, 0.6, (this.pointerSmooth.x - prevX) * 18),
      0.35
    );
    this.pointerVel.y = lerp(
      this.pointerVel.y * velDecay,
      clamp(-0.6, 0.6, (this.pointerSmooth.y - prevY) * 18),
      0.35
    );

    this.pointerActive = lerp(
      this.pointerActive,
      this.pointerActiveTarget,
      1 - Math.exp(-dt * 9)
    );

    this.sharedUniforms.uTime.value = this.elapsedTime;
    this.sharedUniforms.uPointerActive.value = this.pointerActive;

    const moodValues = this.moodBlender.update(dt);
    this.applyMoodUniforms(moodValues);

    const snapshot = this.gardenState.getSnapshot();
    const rainStep = this.rainPool.update(dt, this.elapsedTime, {
      hasCutGrass: snapshot.hasCutGrass,
    });
    this.sharedUniforms.uCutScale.value = rainStep.cutScale;
    this.sharedUniforms.uWetness.value = rainStep.wetness;
    this.sharedUniforms.uRainIntensity.value = rainStep.intensity;
    this.notifyRainListeners(rainStep.isRaining);

    const activeFlowers = this.flowerPool.getActiveFlowers();
    if (rainStep.shouldScatterPetal && activeFlowers.length > 0) {
      const pick = activeFlowers[Math.floor(Math.random() * activeFlowers.length)];
      this.petalPool.spawnPetalBurst(
        pick.x,
        pick.y,
        pick.speciesId,
        this.elapsedTime,
        1
      );
    }

    if (rainStep.didFinishRegrowth) {
      this.gardenState.clearCutGrass();
      this.rainPool.resetCutScale();
      this.sharedUniforms.uCutScale.value = 1;
    }

    if (this.soundscape) {
      this.soundscape.update(this.elapsedTime, {
        rainIntensity: rainStep.intensity,
      });
    }

    if (moodValues.butterflyAlpha > 0.01) {
      this.butterflyPool.update(dt, this.elapsedTime, {
        pointerX: this.pointerSmooth.x,
        pointerY: this.pointerSmooth.y,
        pointerActive: this.pointerActive,
        flowers: activeFlowers,
      });
    }

    this.fireflyPool.update(dt, moodValues.fireflyIntensity, {
      pointerX: this.pointerSmooth.x,
      pointerY: this.pointerSmooth.y,
      pointerActive: this.pointerActive,
    });

    this.petalPool.uploadIfDirty();
    this.renderer.render({ scene: this.scene, sort: false });

    this.rafId = requestAnimationFrame(this.renderFrame);
  };

  destroy() {
    cancelAnimationFrame(this.rafId);
    this.unsubscribe();
    window.removeEventListener("resize", this.handleResize);
    this.canvas.removeEventListener("pointerdown", this.handlePointerDown);
    window.removeEventListener("pointermove", this.handlePointerMove);
    window.removeEventListener("pointerup", this.handlePointerUp);
    window.removeEventListener("pointercancel", this.handlePointerUp);
    this.canvas.removeEventListener("pointerleave", this.handlePointerLeave);
  }
}

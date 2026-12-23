#version 300 es
precision highp float;

#include "./common/meadow-env.glsl"

in vec2 position;
in vec2 aTarget;
in vec4 aDrop;

uniform float uTime;
uniform float uAspect;
uniform float uMargin;
uniform float uRainIntensity;

out vec2 vLocal;
out float vIsSplash;
out float vPhaseFrac;
out float vSun;
out float vAlpha;

void main() {
  float phase = aDrop.x;
  float streakLen = aDrop.y;
  float streakWidth = aDrop.z;
  float seed = aDrop.w;

  if (uRainIntensity <= 0.005) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vAlpha = 0.0;
    return;
  }

  float isSplash = step(0.78, phase);
  vec2 worldUv;

  if (isSplash < 0.5) {
    float fallProgress = phase / 0.78;
    float fallHeight = (1.0 - fallProgress) * 0.42;
    vec2 slantDir = normalize(vec2(-0.18, -0.98));
    vec2 dropHead = aTarget - vec2(slantDir.x * fallHeight / uAspect, slantDir.y * fallHeight);

    vec2 right = vec2(-slantDir.y, slantDir.x);
    vec2 localOffset =
      right * (position.x * streakWidth) +
      slantDir * (position.y * streakLen * 0.5);
    localOffset.x /= uAspect;

    worldUv = dropHead + localOffset;
    vPhaseFrac = fallProgress;
    vAlpha = uRainIntensity * smoothstep(0.0, 0.14, fallProgress) * smoothstep(1.0, 0.88, fallProgress);
  } else {
    float splashProgress = (phase - 0.78) / 0.22;
    float radius = mix(0.006, 0.026, splashProgress) * (0.85 + seed * 0.35);
    vec2 localOffset = vec2((position.x * radius) / uAspect, position.y * radius);
    worldUv = aTarget + localOffset;
    vPhaseFrac = splashProgress;
    vAlpha = uRainIntensity * (1.0 - splashProgress) * 0.85;
  }

  vec2 ndc = meadowUvToNdc(worldUv, uMargin);
  gl_Position = vec4(ndc, 0.0, 1.0);

  vLocal = position;
  vIsSplash = isSplash;
  vSun = sampleCanopyLight(clamp(aTarget, 0.002, 0.998), uTime);
}

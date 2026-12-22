#version 300 es
precision highp float;

#include "./common/meadow-env.glsl"

in vec2 position;
in vec2 aPos;
in vec4 aMeta;
in float aBirthTime;

uniform float uTime;
uniform float uAspect;
uniform float uMargin;
uniform vec2 uPointer;
uniform vec2 uPointerVel;
uniform float uPointerActive;

out vec2 vLocal;
out float vSpecies;
out float vSeed;
out float vSun;
out float vBloom;

float smoothBloom(float x) {
  if (x <= 0.0) return 0.0;
  if (x >= 1.0) return 1.0;
  float easeOut = 1.0 - pow(1.0 - x, 3.0);
  float softSettle = sin(x * 3.14159265) * (1.0 - x) * 0.06;
  return easeOut + softSettle;
}

void main() {
  float species = aMeta.x;
  float radius = aMeta.y;
  float rot = aMeta.z;
  float seed = aMeta.w;

  float age = max(0.0, uTime - aBirthTime);
  float bloom = smoothBloom(clamp(age / 0.42, 0.0, 1.0));

  vec2 clampedUv = clamp(aPos, 0.002, 0.998);
  vec2 wind = sampleWind(clampedUv, uTime);
  vec2 pointerPush = samplePointerPush(clampedUv, uPointer, uPointerVel, uPointerActive, uAspect);

  float swayRot = rot + wind.x * 0.09 + sin(uTime * 1.65 + seed * 6.28318) * 0.025;
  float c = cos(swayRot);
  float s = sin(swayRot);
  mat2 spin = mat2(c, -s, s, c);

  float finalRadius = radius * bloom;
  vec2 localScaled = spin * (position * finalRadius);
  localScaled.x /= uAspect;

  vec2 swayShift = (wind * 0.009 + pointerPush * 0.009) * bloom;
  swayShift.x /= uAspect;

  vec2 worldUv = aPos + swayShift + localScaled;
  vec2 ndc = meadowUvToNdc(worldUv, uMargin);

  float depth = 0.25 - (1.0 - clampedUv.y) * 0.14 - fract(seed * 17.3) * 0.02;

  gl_Position = vec4(ndc, depth, 1.0);

  vLocal = position;
  vSpecies = species;
  vSeed = seed;
  vSun = sampleCanopyLight(clampedUv, uTime);
  vBloom = bloom;
}

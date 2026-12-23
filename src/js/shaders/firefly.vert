#version 300 es
precision highp float;

#include "./common/meadow-env.glsl"

in vec2 position;
in vec2 aPos;
in vec4 aMeta;

uniform float uAspect;
uniform float uMargin;

out vec2 vLocal;
out float vGlow;
out float vWarmth;

void main() {
  float size = aMeta.x;
  float glow = aMeta.y;
  float warmth = aMeta.z;

  if (glow <= 0.005) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vGlow = 0.0;
    return;
  }

  float radius = size * (0.72 + glow * 0.55);
  vec2 quadOffset = vec2((position.x * radius) / uAspect, position.y * radius);
  vec2 worldUv = aPos + quadOffset;
  vec2 ndc = meadowUvToNdc(worldUv, uMargin);

  gl_Position = vec4(ndc, 0.0, 1.0);

  vLocal = position;
  vGlow = glow;
  vWarmth = warmth;
}

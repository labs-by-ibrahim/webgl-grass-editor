#version 300 es
precision highp float;

#include "./common/meadow-env.glsl"

in vec2 position;
in vec2 aPos;
in vec4 aPose;
in vec4 aStyle;

uniform float uTime;
uniform float uAspect;
uniform float uMargin;

out vec2 vLocal;
out float vWingFold;
out float vAltitude;
out float vSpecies;
out float vBank;
out float vIsShadow;
out float vSun;

void main() {
  float heading = aPose.x;
  float size = aPose.y;
  float wingFold = aPose.z;
  float altitude = aPose.w;

  float species = aStyle.x;
  float bank = aStyle.y;
  float isShadow = aStyle.z;

  // Local +Y is the butterfly's head/front and +X is its right wing.
  vec2 forward = vec2(cos(heading), sin(heading));
  vec2 right = vec2(forward.y, -forward.x);

  float scale = isShadow > 0.5
    ? size * (1.02 + altitude * 0.24)
    : size * (0.92 + altitude * 0.24);

  vec2 quadOffset = right * (position.x * scale) + forward * (position.y * scale);
  quadOffset.x /= uAspect;

  vec2 altitudeShift = isShadow > 0.5
    ? vec2(altitude * 0.032 / uAspect, -altitude * 0.036)
    : vec2(0.0, altitude * 0.015);

  vec2 worldUv = aPos + altitudeShift + quadOffset;
  vec2 ndc = meadowUvToNdc(worldUv, uMargin);

  gl_Position = vec4(ndc, 0.0, 1.0);

  vLocal = position;
  vWingFold = wingFold;
  vAltitude = altitude;
  vSpecies = species;
  vBank = bank;
  vIsShadow = isShadow;
  vSun = sampleCanopyLight(clamp(aPos, 0.002, 0.998), uTime);
}

#version 300 es
precision highp float;

#include "./common/meadow-env.glsl"

in vec2 position;
in vec2 aOrigin;
in vec4 aMotion;
in vec4 aColor;
in vec2 aTiming;

uniform float uTime;
uniform float uAspect;
uniform float uMargin;

out vec2 vLocal;
out vec4 vColor;
out float vAlpha;

void main() {
  float birthTime = aTiming.x;
  float duration = aTiming.y;
  float age = uTime - birthTime;

  if (duration <= 0.0 || age < 0.0 || age > duration) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vAlpha = 0.0;
    return;
  }

  float progress = age / duration;
  vec2 vel = aMotion.xy;
  float size = aMotion.z;
  float spinRate = aMotion.w;

  vec2 wind = sampleWind(clamp(aOrigin, 0.0, 1.0), uTime);
  float arcLift = sin(progress * 3.14159265) * 0.032;
  vec2 drift = vel * progress + wind * progress * 0.065 + vec2(0.0, arcLift);
  drift.x /= uAspect;

  float angle = spinRate * age + aOrigin.x * 20.0;
  float c = cos(angle);
  float s = sin(angle);
  float flutterScale = 0.65 + 0.35 * cos(age * 6.5 + spinRate);
  vec2 quad = mat2(c, -s, s, c) * vec2(position.x * size, position.y * size * flutterScale);
  quad.x /= uAspect;

  vec2 uv = aOrigin + drift + quad;
  vec2 ndc = meadowUvToNdc(uv, uMargin);

  gl_Position = vec4(ndc, 0.06, 1.0);

  vLocal = position;
  vColor = aColor;
  vAlpha = smoothstep(0.0, 0.08, progress) * smoothstep(1.0, 0.68, progress);
}

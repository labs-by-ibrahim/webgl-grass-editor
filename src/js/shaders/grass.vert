#version 300 es
precision highp float;

#include "./common/meadow-env.glsl"

in vec2 position;
in vec2 aOffset;
in vec4 aParams;
in vec3 aColorVar;

uniform float uTime;
uniform float uAspect;
uniform float uMargin;
uniform sampler2D uCutMask;
uniform vec2 uMaskTexel;
uniform vec2 uPointer;
uniform vec2 uPointerVel;
uniform float uPointerActive;
uniform float uCutScale;
uniform float uWetness;
uniform vec4 uRainImpacts[8];

out float vHeightFrac;
out float vSide;
out float vCut;
out float vSun;
out float vHighlight;
out vec3 vColorVar;
out float vRimOcclusion;
out float vWetness;

vec2 sampleRainBend(vec2 uv, float time, float aspect) {
  vec2 push = vec2(0.0);
  for (int i = 0; i < 8; i++) {
    vec4 impact = uRainImpacts[i];
    float age = time - impact.z;
    if (age < 0.0 || age > 0.45) {
      continue;
    }
    vec2 delta = uv - impact.xy;
    vec2 scaled = vec2(delta.x * aspect, delta.y);
    float dist = length(scaled);
    float ringRadius = 0.012 + age * 0.14;
    float ringBand = smoothstep(0.036, 0.0, abs(dist - ringRadius));
    float fade = (1.0 - age / 0.45) * impact.w;
    vec2 outward = dist > 0.0005 ? normalize(scaled) : vec2(0.0, 1.0);
    push += outward * ringBand * fade * 0.028;
  }
  return push;
}

void main() {
  float t = position.y;
  float side = position.x;

  vec2 rootUv = aOffset;
  vec2 clampedUv = clamp(rootUv, 0.002, 0.998);

  float cut = texture(uCutMask, clampedUv).r * uCutScale;
  float cutL = texture(uCutMask, clamp(clampedUv - vec2(uMaskTexel.x * 2.0, 0.0), 0.0, 1.0)).r * uCutScale;
  float cutR = texture(uCutMask, clamp(clampedUv + vec2(uMaskTexel.x * 2.0, 0.0), 0.0, 1.0)).r * uCutScale;
  float cutD = texture(uCutMask, clamp(clampedUv - vec2(0.0, uMaskTexel.y * 2.0), 0.0, 1.0)).r * uCutScale;
  float cutU = texture(uCutMask, clamp(clampedUv + vec2(0.0, uMaskTexel.y * 2.0), 0.0, 1.0)).r * uCutScale;
  vec2 cutGrad = vec2(cutR - cutL, cutU - cutD);

  float baseHeight = aParams.x;
  float baseWidth = aParams.y;
  float naturalAngle = aParams.z;
  float phase = aParams.w;

  float cutTrim = smoothstep(0.05, 0.72, cut);

  float borderDist = min(min(rootUv.x, 1.0 - rootUv.x), min(rootUv.y, 1.0 - rootUv.y));
  float borderTrim = mix(0.46, 1.0, smoothstep(0.0, 0.036, borderDist));

  float bladeHeight = baseHeight * borderTrim * mix(1.0, 0.22, cutTrim);
  float bladeWidth = baseWidth * mix(1.0, 0.78, cutTrim);

  float flowAngle = (fbm(clampedUv * 3.4 + vec2(1.7, 5.2)) - 0.5) * 1.85;
  vec2 tuftDir = vec2(cos(naturalAngle), sin(naturalAngle));
  vec2 swirlDir = vec2(cos(flowAngle + 0.95), sin(flowAngle + 0.95));
  vec2 baseDir = normalize(mix(tuftDir, swirlDir, 0.42));

  vec2 wind = sampleWind(clampedUv, uTime);
  float flutter = sin(uTime * 3.0 + phase * 6.28318) * 0.0025;
  vec2 pointerPush = samplePointerPush(clampedUv, uPointer, uPointerVel, uPointerActive, uAspect);
  vec2 rainBend = sampleRainBend(clampedUv, uTime, uAspect);
  vec2 rainWeight = vec2(-0.0022, -0.0045) * uWetness;

  vec2 trenchPart = -cutGrad * (1.0 - cutTrim) * 0.022;

  float bendCurve = t * t;
  vec2 curveNormal = vec2(-baseDir.y, baseDir.x) * (sin(phase * 19.7) * 0.24);

  vec2 bendOffset =
    baseDir * (bladeHeight * t) +
    curveNormal * (bladeHeight * bendCurve) +
    (wind * 0.018 + vec2(flutter, flutter * 0.35) + rainWeight) * bendCurve * mix(1.0, 0.14, cutTrim) +
    (pointerPush * 0.032 + rainBend) * bendCurve * mix(1.0, 0.18, cutTrim) +
    trenchPart * bendCurve;

  bendOffset.x /= uAspect;

  // Scale along each blade's own axis rather than clamping X/Y independently, which kinks edge tips.
  float maxFringe = 0.005 + fract(phase * 37.13) * 0.009;
  vec2 minBound = vec2(-maxFringe / uAspect, -maxFringe);
  vec2 maxBound = vec2(1.0 + maxFringe / uAspect, 1.0 + maxFringe);
  vec2 rawTip = rootUv + bendOffset;
  vec2 overflow = max(vec2(0.0), minBound - rawTip) + max(vec2(0.0), rawTip - maxBound);

  float trimRatio = 1.0;
  if (overflow.x > 0.0 && abs(bendOffset.x) > 0.0001) {
    trimRatio = min(trimRatio, max(0.0, 1.0 - overflow.x / abs(bendOffset.x)));
  }
  if (overflow.y > 0.0 && abs(bendOffset.y) > 0.0001) {
    trimRatio = min(trimRatio, max(0.0, 1.0 - overflow.y / abs(bendOffset.y)));
  }
  vec2 trimmedTip = rootUv + bendOffset * trimRatio;

  vec2 tangent = normalize(vec2(baseDir.x / uAspect, baseDir.y) + vec2(0.0001));
  vec2 normal = vec2(-tangent.y, tangent.x);
  float taper = pow(1.0 - t, 0.78);
  vec2 widthOffset = normal * (side * bladeWidth * taper);
  widthOffset.x /= uAspect;

  vec2 tipUv = trimmedTip + widthOffset;
  vec2 ndc = meadowUvToNdc(tipUv, uMargin);

  gl_Position = vec4(ndc, 0.0, 1.0);

  vHeightFrac = t;
  vSide = side;
  vCut = cutTrim;
  vSun = sampleCanopyLight(clampedUv, uTime);
  vHighlight = clamp(length(wind) * 0.65 + length(pointerPush) * 0.5 + length(rainBend) * 14.0, 0.0, 1.0);
  vColorVar = aColorVar;
  vRimOcclusion = clamp(length(cutGrad) * 1.45, 0.0, 1.0) * (1.0 - cutTrim);
  vWetness = uWetness;
}

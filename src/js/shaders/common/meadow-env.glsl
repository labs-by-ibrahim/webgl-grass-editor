uniform vec2 uCanopyAngle;
uniform float uCanopyStretch;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);

  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));

  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float total = 0.0;
  float amp = 0.52;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    total += amp * valueNoise(p);
    p = rot * p * 2.04 + vec2(17.1, 31.7);
    amp *= 0.5;
  }
  return total;
}

float sampleCanopyLight(vec2 uv, float time) {
  vec2 driftA = vec2(time * 0.022, -time * 0.015);
  vec2 driftB = vec2(-time * 0.018, time * 0.012);

  vec2 centered = uv - 0.5;
  vec2 dir = normalize(uCanopyAngle + vec2(0.0001));
  vec2 perp = vec2(-dir.y, dir.x);
  vec2 stretchedUv =
    0.5 +
    dir * (dot(centered, dir) / max(0.5, uCanopyStretch)) +
    perp * dot(centered, perp);

  float canopyBias = smoothstep(-0.22, 1.15, dot(uv - 0.5, uCanopyAngle) + 0.52);

  float largeBranches = fbm(stretchedUv * vec2(3.1, 2.7) + driftA);
  float leafClusters = fbm(stretchedUv * vec2(6.8, 5.9) + driftB + vec2(4.2, 1.8));
  float sunFlecks = valueNoise(stretchedUv * vec2(12.5, 10.8) + driftA * 1.9);

  float canopyDensity = largeBranches * 0.58 + leafClusters * 0.32 + canopyBias * 0.48;
  float sunMask = 1.0 - smoothstep(0.56, 0.94, canopyDensity);

  float fleck = smoothstep(0.76, 0.94, sunFlecks * leafClusters * 1.42) * 0.58;
  return clamp(sunMask + fleck * (1.0 - sunMask), 0.0, 1.0);
}

vec2 sampleWind(vec2 uv, float time) {
  float gustWave = fbm(uv * vec2(2.6, 2.1) - vec2(time * 0.34, time * 0.16));
  float fineRipple = sin(uv.x * 14.0 + uv.y * 7.0 - time * 2.35) * 0.5 + 0.5;
  float strength = (gustWave - 0.38) * 1.25 + (fineRipple - 0.5) * 0.24;
  return vec2(strength * 0.95, strength * 0.38);
}

vec2 samplePointerPush(vec2 uv, vec2 pointer, vec2 pointerVel, float pointerStrength, float aspect) {
  if (pointerStrength < 0.001) {
    return vec2(0.0);
  }
  vec2 delta = uv - pointer;
  vec2 scaledDelta = vec2(delta.x * aspect, delta.y);
  float dist = length(scaledDelta);
  float radius = 0.14;
  float falloff = smoothstep(radius, 0.0, dist);
  vec2 away = dist > 0.0005 ? normalize(scaledDelta) : vec2(0.0, 1.0);
  vec2 push = away * falloff * 0.75 + pointerVel * falloff * 2.2;
  return push * pointerStrength;
}

vec2 meadowUvToNdc(vec2 uv, float margin) {
  return (uv * 2.0 - 1.0) * (1.0 - margin * 2.0);
}

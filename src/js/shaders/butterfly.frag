#version 300 es
precision highp float;

const int SPECIES_MORPHO = 0;
const int SPECIES_MONARCH = 1;
const int SPECIES_SWALLOWTAIL = 2;

in vec2 vLocal;
in float vWingFold;
in float vAltitude;
in float vSpecies;
in float vBank;
in float vIsShadow;
in float vSun;

uniform vec3 uSunTint;
uniform vec3 uShadowTint;
uniform float uButterflyAlpha;

out vec4 fragColor;

float sampleWingShape(vec2 p, float foldScale, int speciesId) {
  float sx = abs(p.x) / max(0.16, foldScale);
  float sy = p.y;

  vec2 fDelta = vec2(sx - 0.44, sy - 0.22);
  mat2 foreTilt = mat2(0.92, -0.39, 0.39, 0.92);
  vec2 fLocal = foreTilt * fDelta;
  float foreScaleX = 0.46 + smoothstep(-0.35, 0.35, fLocal.y) * 0.06;
  float foreDist = length(vec2(fLocal.x / foreScaleX, fLocal.y / 0.33)) - 1.0;

  vec2 hDelta = vec2(sx - 0.31, sy + 0.31);
  mat2 hindTilt = mat2(0.96, 0.28, -0.28, 0.96);
  vec2 hLocal = hindTilt * hDelta;
  float hAngle = atan(hLocal.y, hLocal.x);
  float scallop = 0.036 * sin(hAngle * 6.0);
  float hindDist = length(vec2(hLocal.x / 0.31, hLocal.y / 0.34)) - (1.0 + scallop);

  float k = 0.16;
  float h = clamp(0.5 + 0.5 * (hindDist - foreDist) / k, 0.0, 1.0);
  float wing = mix(hindDist, foreDist, h) - k * h * (1.0 - h);

  if (speciesId == SPECIES_SWALLOWTAIL) {
    vec2 tailDelta = vec2(sx - 0.26, sy + 0.72);
    mat2 tailTilt = mat2(0.98, 0.18, -0.18, 0.98);
    vec2 tLocal = tailTilt * tailDelta;
    float tailDist = length(vec2(tLocal.x / 0.048, tLocal.y / 0.19)) - 1.0;
    wing = min(wing, tailDist);
  }

  return max(wing, 0.045 - sx);
}

vec3 shadeBlueMorpho(vec2 wp, float wingSdf, float radial, float wingAngle, float glint) {
  float borderMask = smoothstep(-0.20, -0.04, wingSdf);
  float dotWave = pow(0.5 + 0.5 * cos(wingAngle * 15.0), 8.0);
  float whiteDots = dotWave * smoothstep(0.045, 0.01, abs(wingSdf + 0.095)) * 0.85;
  float veins = pow(0.5 + 0.5 * cos(wingAngle * 14.0 + radial * 2.2), 14.0);
  float veinMask = veins * smoothstep(0.12, 0.72, radial) * 0.34;

  vec3 deepCobalt = vec3(0.06, 0.23, 0.66);
  vec3 morphoBlue = vec3(0.15, 0.57, 0.98);
  vec3 skySheen   = vec3(0.58, 0.88, 1.00);

  vec3 col = mix(deepCobalt, morphoBlue, smoothstep(0.12, 0.72, radial));
  col = mix(col, skySheen, glint * 0.48 * smoothstep(0.20, 0.65, radial));
  col *= 1.0 - veinMask;
  col = mix(col, vec3(0.06, 0.08, 0.14), borderMask * 0.92);
  col = mix(col, vec3(0.95, 0.97, 1.0), whiteDots);
  return col;
}

vec3 shadeMonarch(vec2 wp, float wingSdf, float radial, float wingAngle, float glint) {
  float borderMask = smoothstep(-0.24, -0.05, wingSdf);
  float spotA = pow(0.5 + 0.5 * cos(wingAngle * 18.0), 10.0)
    * smoothstep(0.042, 0.01, abs(wingSdf + 0.085));
  float spotB = pow(0.5 + 0.5 * cos(wingAngle * 18.0 + 1.57), 10.0)
    * smoothstep(0.038, 0.01, abs(wingSdf + 0.155));
  float whiteSpots = clamp(spotA + spotB * 0.85, 0.0, 1.0);

  float radialVeins = pow(0.5 + 0.5 * cos(wingAngle * 11.0 + radial * 1.4), 10.0);
  float cellCross = smoothstep(0.045, 0.01, abs(radial - 0.38)) * smoothstep(0.05, 0.35, wp.y + 0.2);
  float veinMask = clamp(radialVeins * smoothstep(0.10, 0.75, radial) * 0.88 + cellCross * 0.7, 0.0, 1.0);

  vec3 deepAmber  = vec3(0.84, 0.26, 0.04);
  vec3 brightTang = vec3(0.99, 0.53, 0.08);
  vec3 warmGold   = vec3(1.00, 0.74, 0.22);

  vec3 col = mix(deepAmber, brightTang, smoothstep(0.14, 0.65, radial));
  col = mix(col, warmGold, glint * 0.32 * smoothstep(0.18, 0.58, radial));
  col = mix(col, vec3(0.06, 0.05, 0.05), max(veinMask * 0.88, borderMask * 0.96));
  col = mix(col, vec3(0.98, 0.96, 0.92), whiteSpots * 0.95);
  return col;
}

vec3 shadeSwallowtail(vec2 wp, float wingSdf, float radial, float wingAngle, float glint) {
  float borderMask = smoothstep(-0.23, -0.05, wingSdf);
  float yellowCrescents = pow(0.5 + 0.5 * cos(wingAngle * 16.0), 9.0)
    * smoothstep(0.042, 0.01, abs(wingSdf + 0.095));

  float inUpperFore = smoothstep(0.06, 0.28, wp.y) * smoothstep(0.75, 0.25, wp.x);
  float stripeWave = smoothstep(0.52, 0.82, cos(wp.x * 23.0 - 0.6));
  float tigerStripes = inUpperFore * stripeWave * smoothstep(0.15, 0.55, wp.y);

  float inLowerHind = smoothstep(-0.08, -0.35, wp.y);
  float blueDust = inLowerHind * smoothstep(0.09, 0.01, abs(wingSdf + 0.16)) * 0.85;
  float orangeSpot = smoothstep(0.11, 0.04, length(wp - vec2(0.16, -0.52)));

  float veins = pow(0.5 + 0.5 * cos(wingAngle * 12.0), 18.0) * smoothstep(0.15, 0.70, radial) * 0.42;

  vec3 lemonYellow = vec3(0.99, 0.88, 0.20);
  vec3 butterGold  = vec3(0.94, 0.74, 0.10);
  vec3 col = mix(butterGold, lemonYellow, smoothstep(0.15, 0.68, radial) + glint * 0.22);

  col = mix(col, vec3(0.08, 0.08, 0.09), clamp(veins + tigerStripes * 0.88, 0.0, 0.92));
  col = mix(col, vec3(0.07, 0.07, 0.08), borderMask * 0.95);
  col = mix(col, vec3(0.30, 0.64, 0.96), blueDust * 0.72);
  col = mix(col, vec3(0.96, 0.34, 0.12), orangeSpot * 0.9);
  col = mix(col, vec3(0.99, 0.91, 0.34), yellowCrescents * 0.9);
  return col;
}

vec3 shadePaintedLady(vec2 wp, float wingSdf, float radial, float wingAngle, float glint) {
  float borderMask = smoothstep(-0.17, -0.04, wingSdf);

  float apexMask = smoothstep(0.42, 0.62, wp.x * 0.78 + wp.y * 0.82);
  float whitePatchA = smoothstep(0.11, 0.04, length(wp - vec2(0.58, 0.42)));
  float whitePatchB = smoothstep(0.075, 0.025, length(wp - vec2(0.74, 0.27)));
  float whitePatchC = smoothstep(0.06, 0.02, length(wp - vec2(0.46, 0.53)));
  float apexSpots = clamp(whitePatchA + whitePatchB + whitePatchC, 0.0, 1.0);

  float midSpots = smoothstep(0.68, 0.88, sin(wp.x * 24.0) * cos(wp.y * 22.0))
    * smoothstep(0.15, 0.50, radial) * (1.0 - apexMask) * 0.78;
  float eyeRing = smoothstep(0.08, 0.03, length(wp - vec2(0.38, -0.34)))
    + smoothstep(0.07, 0.025, length(wp - vec2(0.24, -0.46)));

  vec3 apricot = vec3(0.95, 0.55, 0.31);
  vec3 roseTerracotta = vec3(0.84, 0.37, 0.24);
  vec3 warmCream = vec3(0.99, 0.77, 0.56);

  vec3 col = mix(roseTerracotta, apricot, smoothstep(0.14, 0.62, radial));
  col = mix(col, warmCream, glint * 0.35 * smoothstep(0.16, 0.55, radial));
  col = mix(col, vec3(0.11, 0.08, 0.07), clamp(midSpots + eyeRing * 0.85, 0.0, 0.92));
  col = mix(col, vec3(0.09, 0.07, 0.07), max(borderMask * 0.9, apexMask * 0.95));
  col = mix(col, vec3(0.98, 0.97, 0.94), apexSpots * 0.95);
  return col;
}

void main() {
  vec2 p = vLocal;
  int speciesId = int(floor(vSpecies + 0.5));
  float sideSign = p.x >= 0.0 ? 1.0 : -1.0;

  float bankTilt = clamp(vBank * 0.16 * sideSign, -0.18, 0.18);
  float foldScale = clamp(vWingFold + bankTilt, 0.16, 1.05);

  float wingSdf = sampleWingShape(p, foldScale, speciesId);

  float bodyX = abs(p.x) / 0.062;
  float bodyY = (p.y + 0.04) / 0.48;
  float bodyTaper = 1.0 - smoothstep(0.0, 1.0, abs(bodyY)) * 0.42;
  float bodyDist = length(vec2(bodyX / max(0.35, bodyTaper), bodyY)) - 1.0;

  if (vIsShadow > 0.5) {
    if (uButterflyAlpha <= 0.01) {
      discard;
    }
    float blur = mix(0.10, 0.34, vAltitude);
    float shadowShape = min(wingSdf, bodyDist);
    float shadowMask = smoothstep(blur, -0.10, shadowShape);
    float opacity = mix(0.36, 0.12, vAltitude) * shadowMask * uButterflyAlpha;
    if (opacity < 0.01) {
      discard;
    }
    fragColor = vec4(vec3(0.04, 0.11, 0.04) * uShadowTint, opacity);
    return;
  }

  if (uButterflyAlpha <= 0.01) {
    discard;
  }

  float wingMask = smoothstep(0.04, -0.04, wingSdf);
  float bodyMask = smoothstep(0.08, -0.06, bodyDist);

  float antX = abs(p.x) - (0.04 + pow(max(0.0, p.y - 0.38), 1.55) * 0.58);
  float antMask = smoothstep(0.022, 0.004, abs(antX))
    * smoothstep(0.38, 0.44, p.y)
    * smoothstep(0.76, 0.68, p.y);

  float totalAlpha = max(max(wingMask, bodyMask), antMask);
  if (totalAlpha < 0.015) {
    discard;
  }

  float sx = abs(p.x) / max(0.16, foldScale);
  vec2 wp = vec2(sx, p.y);
  float radial = length(vec2(sx, p.y * 0.92));
  float wingAngle = atan(p.y, sx);
  float glint = pow(clamp(1.0 - abs(vWingFold - 0.62) * 1.45, 0.0, 1.0), 1.8);

  vec3 wingColor;
  if (speciesId == SPECIES_MORPHO) {
    wingColor = shadeBlueMorpho(wp, wingSdf, radial, wingAngle, glint);
  } else if (speciesId == SPECIES_MONARCH) {
    wingColor = shadeMonarch(wp, wingSdf, radial, wingAngle, glint);
  } else if (speciesId == SPECIES_SWALLOWTAIL) {
    wingColor = shadeSwallowtail(wp, wingSdf, radial, wingAngle, glint);
  } else {
    wingColor = shadePaintedLady(wp, wingSdf, radial, wingAngle, glint);
  }

  float sunLight = mix(0.68, 1.12, vSun);
  vec3 moodTint = mix(
    mix(vec3(1.0), uShadowTint, 0.45),
    mix(vec3(1.0), uSunTint, 0.45),
    vSun
  );
  wingColor *= sunLight * moodTint;

  vec3 bodyColor = vec3(0.08, 0.09, 0.12) * mix(0.85, 1.15, vSun) * moodTint;
  vec3 finalColor = mix(wingColor, bodyColor, max(bodyMask, antMask));

  fragColor = vec4(finalColor, totalAlpha * uButterflyAlpha);
}

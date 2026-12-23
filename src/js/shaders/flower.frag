#version 300 es
precision highp float;

const int SPECIES_DAISY = 0;
const int SPECIES_ROSE = 1;
const int SPECIES_MARIGOLD = 2;
const int SPECIES_VIOLET = 3;
const int SPECIES_POPPY = 4;

const vec2 SUN_DIR = vec2(-0.5822, 0.8130);

in vec2 vLocal;
in float vSpecies;
in float vSeed;
in float vSun;
in float vBloom;

uniform vec3 uSunTint;
uniform vec3 uShadowTint;
uniform vec2 uFlowerLightRange;

out vec4 fragColor;

float hash1(float n) {
  return fract(sin(n * 127.1) * 43758.5453);
}

vec4 blendOver(vec4 dst, vec4 src) {
  float outA = src.a + dst.a * (1.0 - src.a);
  vec3 outRgb = outA > 0.0001
    ? (src.rgb * src.a + dst.rgb * dst.a * (1.0 - src.a)) / outA
    : vec3(0.0);
  return vec4(outRgb, outA);
}

vec4 sampleCalyxLeaves(vec2 p, float seed, float leafReach) {
  vec4 result = vec4(0.0);
  for (int i = 0; i < 3; i++) {
    float baseAngle = seed * 6.28318 + float(i) * 2.18 + hash1(seed * 19.0 + float(i)) * 0.45;
    float c = cos(baseAngle);
    float s = sin(baseAngle);
    vec2 lp = mat2(c, s, -s, c) * p;

    vec2 shifted = vec2(lp.x - leafReach * 0.46, lp.y);
    float taper = 1.0 - smoothstep(0.0, leafReach * 0.55, abs(shifted.x)) * 0.45;
    float dist = length(vec2(shifted.x / (leafReach * 0.52), shifted.y / (leafReach * 0.21 * taper))) - 1.0;
    float mask = smoothstep(0.08, -0.06, dist);
    if (mask <= 0.01) {
      continue;
    }

    float midrib = smoothstep(0.04, 0.0, abs(shifted.y));
    float tipLight = smoothstep(-leafReach * 0.4, leafReach * 0.45, shifted.x);
    vec3 leafCol = mix(vec3(0.08, 0.24, 0.07), vec3(0.22, 0.46, 0.14), tipLight);
    leafCol += vec3(0.06, 0.10, 0.03) * midrib;
    result = blendOver(result, vec4(leafCol, mask * 0.92));
  }
  return result;
}

vec4 shadeDaisy(vec2 p, float r, float angle, float seed) {
  float sunShade = 0.88 + 0.16 * dot(normalize(p + vec2(0.0001)), SUN_DIR);
  vec4 acc = sampleCalyxLeaves(p, seed, 0.86);

  float backN = 11.0;
  float backSector = floor((angle + 3.14159265) / (6.2831853 / backN));
  float backLen = 0.78 + hash1(backSector + seed * 31.0) * 0.11;
  float backWave = pow(0.5 + 0.5 * cos(angle * backN + 0.28), 0.48);
  float backEdge = 0.26 + (backLen - 0.26) * backWave;
  float backMask = smoothstep(backEdge + 0.025, backEdge - 0.022, r);
  vec3 backCol = mix(vec3(0.82, 0.82, 0.76), vec3(0.95, 0.94, 0.89), smoothstep(0.24, backEdge, r));
  backCol *= sunShade * 0.94;
  acc = blendOver(acc, vec4(backCol, backMask));

  float frontN = 11.0;
  float frontSector = floor((angle + 3.14159265) / (6.2831853 / frontN));
  float frontLen = 0.76 + hash1(frontSector + seed * 57.0 + 7.0) * 0.12;
  float frontWave = pow(0.5 + 0.5 * cos(angle * frontN), 0.44);
  float tipNotch = 0.014 * smoothstep(0.85, 1.0, frontWave) * (0.5 + 0.5 * cos(angle * frontN * 2.0));
  float frontEdge = 0.28 + (frontLen - 0.28) * frontWave - tipNotch;
  float frontMask = smoothstep(frontEdge + 0.024, frontEdge - 0.02, r);
  float crease = 0.95 + 0.05 * cos(angle * frontN * 2.0);
  vec3 frontCol = mix(vec3(0.93, 0.91, 0.82), vec3(1.0, 0.995, 0.98), smoothstep(0.24, frontEdge, r));
  frontCol *= crease * sunShade;

  float frontDrop = smoothstep(frontEdge + 0.055, frontEdge - 0.01, length(p - vec2(0.025, -0.025))) * 0.20;
  acc.rgb *= 1.0 - frontDrop * (1.0 - frontMask);
  acc = blendOver(acc, vec4(frontCol, frontMask));

  float coreRadius = 0.27;
  float coreShadow = smoothstep(coreRadius + 0.06, coreRadius - 0.02, length(p - vec2(0.025, -0.025))) * 0.28;
  acc.rgb *= 1.0 - coreShadow;

  float coreMask = smoothstep(coreRadius + 0.02, coreRadius - 0.02, r);
  float domeLight = clamp(0.65 + 0.45 * dot(p / coreRadius, SUN_DIR), 0.35, 1.15);
  float pollen = 0.88 + 0.12 * sin(p.x * 64.0 + seed * 10.0) * cos(p.y * 64.0);
  vec3 coreBase = mix(vec3(0.98, 0.78, 0.14), vec3(0.74, 0.44, 0.04), smoothstep(0.05, coreRadius, r));
  float rimRing = smoothstep(0.04, 0.0, abs(r - coreRadius * 0.82));
  coreBase = mix(coreBase, vec3(0.62, 0.38, 0.04), rimRing * 0.45);
  coreBase *= domeLight * pollen;
  acc = blendOver(acc, vec4(coreBase, coreMask));

  return acc;
}

vec4 shadeRose(vec2 p, float r, float angle, float seed) {
  float sunShade = 0.88 + 0.16 * dot(normalize(p + vec2(0.0001)), SUN_DIR);
  vec4 acc = sampleCalyxLeaves(p, seed, 0.90);

  float a1 = angle + seed * 6.28;
  float outerEdge = 0.68 + 0.17 * pow(0.5 + 0.5 * cos(a1 * 5.0), 0.7) - 0.03 * cos(a1 * 10.0);
  float outerMask = smoothstep(outerEdge + 0.025, outerEdge - 0.025, r);
  vec3 outerCol = mix(vec3(0.84, 0.34, 0.49), vec3(0.99, 0.80, 0.86), smoothstep(0.20, outerEdge, r));
  outerCol = mix(outerCol, vec3(1.0, 0.94, 0.96), smoothstep(outerEdge - 0.12, outerEdge, r) * 0.72);
  outerCol *= sunShade * (0.94 + 0.06 * sin(a1 * 5.0));
  acc = blendOver(acc, vec4(outerCol, outerMask));

  float a2 = a1 + 0.62;
  float midEdge = 0.50 + 0.14 * pow(0.5 + 0.5 * cos(a2 * 5.0), 0.75) - 0.02 * cos(a2 * 10.0);
  float midShadow = smoothstep(midEdge + 0.075, midEdge - 0.02, r) * 0.30;
  acc.rgb *= 1.0 - midShadow;
  float midMask = smoothstep(midEdge + 0.022, midEdge - 0.022, r);
  vec3 midCol = mix(vec3(0.76, 0.22, 0.40), vec3(0.97, 0.63, 0.74), smoothstep(0.14, midEdge, r));
  midCol = mix(midCol, vec3(1.0, 0.88, 0.92), smoothstep(midEdge - 0.08, midEdge, r) * 0.65);
  midCol *= sunShade;
  acc = blendOver(acc, vec4(midCol, midMask));

  float a3 = a2 + 0.55 + r * 2.8;
  float innerEdge = 0.30 + 0.09 * (0.5 + 0.5 * cos(a3 * 5.0));
  float innerShadow = smoothstep(innerEdge + 0.06, innerEdge - 0.015, r) * 0.34;
  acc.rgb *= 1.0 - innerShadow;
  float innerMask = smoothstep(innerEdge + 0.02, innerEdge - 0.02, r);
  vec3 innerCol = mix(vec3(0.62, 0.12, 0.29), vec3(0.93, 0.45, 0.60), smoothstep(0.06, innerEdge, r));
  innerCol = mix(innerCol, vec3(0.99, 0.78, 0.84), smoothstep(innerEdge - 0.055, innerEdge, r) * 0.6);
  acc = blendOver(acc, vec4(innerCol, innerMask));

  float heartMask = smoothstep(0.13, 0.06, r);
  float stamens = smoothstep(0.032, 0.0, abs(r - 0.105)) * (0.5 + 0.5 * cos(angle * 16.0));
  vec3 heartCol = mix(vec3(0.99, 0.88, 0.46), vec3(0.82, 0.42, 0.20), smoothstep(0.0, 0.11, r));
  acc = blendOver(acc, vec4(heartCol, heartMask * 0.92));
  acc = blendOver(acc, vec4(vec3(1.0, 0.96, 0.68), stamens * 0.8));

  return acc;
}

vec4 shadeMarigold(vec2 p, float r, float angle, float seed) {
  float sunShade = 0.88 + 0.16 * dot(normalize(p + vec2(0.0001)), SUN_DIR);
  vec4 acc = sampleCalyxLeaves(p, seed, 0.88);

  float a1 = angle + seed * 6.28;
  float ruffle1 = 0.032 * sin(a1 * 28.0);
  float edge1 = 0.66 + 0.19 * pow(0.5 + 0.5 * cos(a1 * 12.0), 0.6) + ruffle1;
  float mask1 = smoothstep(edge1 + 0.024, edge1 - 0.024, r);
  vec3 col1 = mix(vec3(0.86, 0.38, 0.03), vec3(0.99, 0.78, 0.14), smoothstep(0.28, edge1, r));
  col1 = mix(col1, vec3(1.0, 0.91, 0.36), smoothstep(edge1 - 0.08, edge1, r) * 0.6);
  col1 *= sunShade;
  acc = blendOver(acc, vec4(col1, mask1));

  float a2 = a1 + 0.28;
  float edge2 = 0.46 + 0.15 * pow(0.5 + 0.5 * cos(a2 * 10.0), 0.65) + 0.024 * sin(a2 * 24.0);
  acc.rgb *= 1.0 - smoothstep(edge2 + 0.065, edge2 - 0.015, r) * 0.34;
  float mask2 = smoothstep(edge2 + 0.022, edge2 - 0.022, r);
  vec3 col2 = mix(vec3(0.76, 0.25, 0.02), vec3(0.99, 0.62, 0.08), smoothstep(0.16, edge2, r));
  col2 = mix(col2, vec3(1.0, 0.84, 0.24), smoothstep(edge2 - 0.06, edge2, r) * 0.55);
  col2 *= sunShade;
  acc = blendOver(acc, vec4(col2, mask2));

  float a3 = a2 + 0.36;
  float edge3 = 0.27 + 0.10 * pow(0.5 + 0.5 * cos(a3 * 8.0), 0.7);
  acc.rgb *= 1.0 - smoothstep(edge3 + 0.055, edge3 - 0.015, r) * 0.36;
  float mask3 = smoothstep(edge3 + 0.02, edge3 - 0.02, r);
  vec3 col3 = mix(vec3(0.58, 0.16, 0.02), vec3(0.95, 0.48, 0.05), smoothstep(0.06, edge3, r));
  acc = blendOver(acc, vec4(col3, mask3));

  float coreMask = smoothstep(0.14, 0.09, r);
  float grain = 0.86 + 0.14 * sin(p.x * 70.0) * cos(p.y * 70.0);
  acc = blendOver(acc, vec4(vec3(0.46, 0.16, 0.02) * grain, coreMask));

  return acc;
}

vec4 shadeViolet(vec2 p, float r, float angle, float seed) {
  float sunShade = 0.88 + 0.16 * dot(normalize(p + vec2(0.0001)), SUN_DIR);
  vec4 acc = sampleCalyxLeaves(p, seed, 0.84);

  vec2 upperL = p - vec2(-0.24, 0.30);
  vec2 upperR = p - vec2(0.24, 0.30);
  float uDist = min(
    length(vec2(upperL.x / 0.34, upperL.y / 0.36)) - 1.0,
    length(vec2(upperR.x / 0.34, upperR.y / 0.36)) - 1.0
  );
  float uMask = smoothstep(0.06, -0.05, uDist);
  vec3 uCol = mix(vec3(0.28, 0.10, 0.52), vec3(0.54, 0.30, 0.82), smoothstep(0.12, 0.72, r));
  uCol = mix(uCol, vec3(0.84, 0.74, 0.98), smoothstep(-0.18, 0.0, uDist) * 0.45);
  acc = blendOver(acc, vec4(uCol * sunShade, uMask));

  vec2 sideL = p - vec2(-0.34, -0.02);
  vec2 sideR = p - vec2(0.34, -0.02);
  float sDist = min(
    length(vec2(sideL.x / 0.36, sideL.y / 0.28)) - 1.0,
    length(vec2(sideR.x / 0.36, sideR.y / 0.28)) - 1.0
  );
  acc.rgb *= 1.0 - smoothstep(0.12, -0.04, sDist) * 0.24;
  float sMask = smoothstep(0.06, -0.05, sDist);
  vec3 sCol = mix(vec3(0.42, 0.22, 0.68), vec3(0.80, 0.68, 0.97), smoothstep(0.16, 0.68, r));
  sCol = mix(sCol, vec3(0.95, 0.91, 1.0), smoothstep(-0.16, 0.0, sDist) * 0.52);
  acc = blendOver(acc, vec4(sCol * sunShade, sMask));

  vec2 apron = p - vec2(0.0, -0.32);
  float aDist = length(vec2(apron.x / 0.44, apron.y / 0.38)) - 1.0;
  acc.rgb *= 1.0 - smoothstep(0.12, -0.04, aDist) * 0.25;
  float aMask = smoothstep(0.06, -0.05, aDist);
  vec3 aCol = mix(vec3(0.48, 0.26, 0.76), vec3(0.83, 0.73, 0.98), smoothstep(0.14, 0.70, r));
  aCol = mix(aCol, vec3(0.97, 0.94, 1.0), smoothstep(-0.15, 0.0, aDist) * 0.55);
  acc = blendOver(acc, vec4(aCol * sunShade, aMask));

  float whiskers = pow(0.5 + 0.5 * cos(angle * 15.0), 10.0) * smoothstep(0.34, 0.07, r) * acc.a;
  acc.rgb = mix(acc.rgb, vec3(0.16, 0.05, 0.30), whiskers * 0.75);

  float goldenEye = smoothstep(0.18, 0.06, length(p - vec2(0.0, -0.04)));
  float brightCore = smoothstep(0.07, 0.02, r);
  acc = blendOver(acc, vec4(vec3(0.99, 0.84, 0.24), goldenEye * 0.95));
  acc = blendOver(acc, vec4(vec3(0.96, 0.54, 0.08), brightCore));

  return acc;
}

vec4 shadePoppy(vec2 p, float r, float angle, float seed) {
  float sunShade = 0.88 + 0.16 * dot(normalize(p + vec2(0.0001)), SUN_DIR);
  vec4 acc = sampleCalyxLeaves(p, seed, 0.86);

  float a0 = angle + seed * 6.28;
  for (int layer = 0; layer < 2; layer++) {
    float rot = a0 + float(layer) * 0.785398;
    float w2 = cos(rot * 2.0);
    float ruffle = 0.042 * sin(rot * 14.0 + seed * 17.0) + 0.022 * cos(rot * 22.0);
    float edge = 0.64 + 0.21 * abs(w2) + ruffle - float(layer) * 0.04;
    float petalMask = smoothstep(edge + 0.025, edge - 0.025, r);

    if (layer == 1) {
      float overlapShadow = smoothstep(edge + 0.07, edge - 0.02, r) * 0.28;
      acc.rgb *= 1.0 - overlapShadow;
    }

    float silkCrease = 0.91 + 0.09 * sin(rot * 18.0 + r * 5.0);
    vec3 darkHeart = vec3(0.24, 0.02, 0.03);
    vec3 deepScarlet = vec3(0.84, 0.09, 0.08);
    vec3 sunVermilion = vec3(0.99, 0.29, 0.16);

    vec3 col = mix(darkHeart, deepScarlet, smoothstep(0.16, 0.44, r));
    col = mix(col, sunVermilion, smoothstep(0.50, edge, r) * 0.72);
    col *= silkCrease * sunShade;
    acc = blendOver(acc, vec4(col, petalMask));
  }

  float podMask = smoothstep(0.22, 0.16, r);
  float podHighlight = 0.75 + 0.35 * dot(p / 0.22, SUN_DIR);
  vec3 podCol = mix(vec3(0.07, 0.06, 0.08), vec3(0.22, 0.26, 0.14), smoothstep(0.16, 0.03, r)) * podHighlight;
  float stamenRing = smoothstep(0.042, 0.0, abs(r - 0.215)) * (0.45 + 0.55 * pow(0.5 + 0.5 * cos(angle * 22.0), 2.0));

  acc = blendOver(acc, vec4(podCol, podMask));
  acc = blendOver(acc, vec4(vec3(0.14, 0.10, 0.16), stamenRing * 0.85));
  acc = blendOver(acc, vec4(vec3(0.52, 0.45, 0.30), stamenRing * smoothstep(0.02, 0.0, abs(r - 0.23)) * 0.7));

  return acc;
}

vec4 sampleMiniForgetMeNot(vec2 p, float scale, float rotOffset, float hueMix) {
  vec2 sp = p / scale;
  float r = length(sp);
  if (r > 1.05) {
    return vec4(0.0);
  }
  float a = atan(sp.y, sp.x) + rotOffset;
  float petals = pow(0.5 + 0.5 * cos(a * 5.0), 0.65);
  float edge = 0.42 + 0.46 * petals;
  float mask = smoothstep(edge + 0.05, edge - 0.04, r);
  if (mask <= 0.01) {
    return vec4(0.0);
  }

  float sunShade = 0.90 + 0.14 * dot(normalize(sp + vec2(0.0001)), SUN_DIR);
  vec3 skyBlue = mix(vec3(0.28, 0.58, 0.95), vec3(0.46, 0.66, 0.98), hueMix);
  vec3 softEdge = mix(vec3(0.66, 0.86, 1.0), vec3(0.82, 0.78, 0.99), hueMix * 0.45);
  vec3 col = mix(skyBlue, softEdge, smoothstep(0.24, edge, r)) * sunShade;

  float whiteRing = smoothstep(0.28, 0.18, r);
  float goldEye = smoothstep(0.19, 0.11, r);
  float deepCenter = smoothstep(0.09, 0.04, r);
  col = mix(col, vec3(0.98, 0.99, 1.0), whiteRing * 0.85);
  col = mix(col, vec3(0.99, 0.88, 0.26), goldEye);
  col = mix(col, vec3(0.92, 0.54, 0.08), deepCenter);

  return vec4(col, mask);
}

vec4 shadeForgetMeNot(vec2 p, float seed) {
  vec4 acc = sampleCalyxLeaves(p, seed, 0.92);
  acc = blendOver(acc, sampleMiniForgetMeNot(p - vec2(-0.34, 0.26), 0.44, seed * 6.0, 0.15));
  acc = blendOver(acc, sampleMiniForgetMeNot(p - vec2(0.32, 0.24), 0.41, seed * 9.0 + 1.2, 0.65));
  acc = blendOver(acc, sampleMiniForgetMeNot(p - vec2(-0.26, -0.30), 0.40, seed * 4.0 + 2.4, 0.40));
  acc = blendOver(acc, sampleMiniForgetMeNot(p - vec2(0.30, -0.24), 0.43, seed * 7.0 + 3.1, 0.25));
  acc = blendOver(acc, sampleMiniForgetMeNot(p - vec2(0.02, 0.02), 0.46, seed * 5.0 + 0.8, 0.05));
  return acc;
}

void main() {
  if (vBloom < 0.02) {
    discard;
  }

  vec2 p = vLocal;
  float r = length(p);
  if (r > 1.0) {
    discard;
  }

  float angle = atan(p.y, p.x);
  int speciesId = int(floor(vSpecies + 0.5));

  float shadowDist = length(p - vec2(0.08, -0.09));
  float shadowMask = smoothstep(0.88, 0.16, shadowDist) * 0.36;

  vec4 blossom;
  if (speciesId == SPECIES_DAISY) {
    blossom = shadeDaisy(p, r, angle, vSeed);
  } else if (speciesId == SPECIES_ROSE) {
    blossom = shadeRose(p, r, angle, vSeed);
  } else if (speciesId == SPECIES_MARIGOLD) {
    blossom = shadeMarigold(p, r, angle, vSeed);
  } else if (speciesId == SPECIES_VIOLET) {
    blossom = shadeViolet(p, r, angle, vSeed);
  } else if (speciesId == SPECIES_POPPY) {
    blossom = shadePoppy(p, r, angle, vSeed);
  } else {
    blossom = shadeForgetMeNot(p, vSeed);
  }

  float lightFactor = mix(uFlowerLightRange.x, uFlowerLightRange.y, vSun);
  vec3 moodTint = mix(
    mix(vec3(0.86, 0.93, 0.97), uShadowTint, 0.55),
    mix(vec3(1.04, 1.01, 0.96), uSunTint, 0.55),
    vSun
  );
  blossom.rgb *= lightFactor * moodTint;

  vec3 shadowColor = vec3(0.04, 0.13, 0.04) * uShadowTint;
  float finalAlpha = max(blossom.a, shadowMask * (1.0 - blossom.a));
  vec3 finalColor = mix(shadowColor, blossom.rgb, blossom.a);

  if (finalAlpha < 0.02) {
    discard;
  }

  fragColor = vec4(finalColor, finalAlpha);
}

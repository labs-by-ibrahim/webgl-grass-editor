#version 300 es
precision highp float;

const int SPECIES_DAISY = 0;
const int SPECIES_WILD_ROSE = 1;
const int SPECIES_MARIGOLD = 2;
const int SPECIES_LILAC = 3;
const int SPECIES_POPPY = 4;

in vec2 vLocal;
in float vSpecies;
in float vSeed;
in float vSun;
in float vBloom;

out vec4 fragColor;

void sampleForgetMeNotBlossom(vec2 p, float rotOffset, inout float alphaOut, inout vec3 colorOut) {
  float r = length(p);
  float a = atan(p.y, p.x) + rotOffset;
  float petals = 0.5 + 0.5 * cos(a * 5.0);
  float petalEdge = 0.20 + 0.16 * pow(petals, 0.72);
  float mask = smoothstep(petalEdge + 0.025, petalEdge - 0.02, r);
  if (mask <= 0.01) {
    return;
  }

  vec3 petalBase = mix(vec3(0.32, 0.62, 0.94), vec3(0.58, 0.80, 0.99), smoothstep(0.06, petalEdge, r));
  float eyeMask = smoothstep(0.11, 0.075, r);
  float innerDot = smoothstep(0.055, 0.03, r);
  vec3 col = mix(petalBase, vec3(0.99, 0.92, 0.45), eyeMask);
  col = mix(col, vec3(0.95, 0.62, 0.12), innerDot);

  colorOut = mix(colorOut, col, mask);
  alphaOut = max(alphaOut, mask);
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

  float shadowDist = length(p - vec2(0.09, -0.10));
  float shadowMask = smoothstep(0.86, 0.18, shadowDist) * 0.34;

  float flowerAlpha = 0.0;
  vec3 flowerColor = vec3(0.0);

  if (speciesId == SPECIES_DAISY) {
    float count = 13.0;
    float wave = 0.5 + 0.5 * cos(angle * count);
    float petalLen = 0.44 + 0.44 * pow(wave, 0.55);
    float jitter = 0.04 * sin(angle * 3.0 + vSeed * 25.0);
    float edge = petalLen + jitter;

    float petalMask = smoothstep(edge + 0.03, edge - 0.025, r);
    float vein = 0.94 + 0.06 * cos(angle * count);
    vec3 whitePetal = mix(vec3(0.92, 0.91, 0.84), vec3(1.0, 0.995, 0.975), smoothstep(0.24, edge, r));
    whitePetal *= vein;

    float coreMask = smoothstep(0.30, 0.24, r);
    float pollenDots = 0.88 + 0.12 * sin(p.x * 48.0) * cos(p.y * 48.0);
    vec3 coreColor = mix(vec3(0.95, 0.74, 0.14), vec3(0.76, 0.46, 0.06), smoothstep(0.04, 0.27, r));
    coreColor *= pollenDots;

    flowerColor = mix(whitePetal, coreColor, coreMask);
    flowerAlpha = max(petalMask, coreMask);
  } else if (speciesId == SPECIES_WILD_ROSE) {
    float w5 = cos(angle * 5.0);
    float notch = 0.045 * cos(angle * 10.0);
    float edge = 0.64 + 0.24 * (0.5 + 0.5 * w5) - notch;
    float petalMask = smoothstep(edge + 0.03, edge - 0.03, r);

    float fold = 0.5 + 0.5 * sin(angle * 5.0 + 0.5);
    vec3 deepPink = vec3(0.88, 0.42, 0.56);
    vec3 softPink = vec3(0.99, 0.78, 0.85);
    vec3 paleEdge = vec3(1.0, 0.92, 0.95);

    vec3 petalCol = mix(deepPink, softPink, smoothstep(0.14, 0.62, r));
    petalCol = mix(petalCol, paleEdge, smoothstep(0.60, edge, r) * 0.65);
    petalCol *= 0.93 + 0.07 * fold;

    float coreMask = smoothstep(0.21, 0.15, r);
    float stamenRing = smoothstep(0.04, 0.0, abs(r - 0.16)) * (0.5 + 0.5 * cos(angle * 16.0));
    vec3 coreCol = mix(vec3(0.98, 0.85, 0.42), vec3(0.84, 0.52, 0.20), smoothstep(0.0, 0.17, r));

    flowerColor = mix(petalCol, coreCol, coreMask);
    flowerColor = mix(flowerColor, vec3(1.0, 0.95, 0.65), stamenRing * 0.7);
    flowerAlpha = max(petalMask, coreMask);
  } else if (speciesId == SPECIES_MARIGOLD) {
    float outerWave = 0.5 + 0.5 * cos(angle * 12.0);
    float outerEdge = 0.62 + 0.26 * pow(outerWave, 0.65);
    float outerMask = smoothstep(outerEdge + 0.03, outerEdge - 0.03, r);

    float innerWave = 0.5 + 0.5 * cos(angle * 9.0 + 0.35);
    float innerEdge = 0.42 + 0.18 * pow(innerWave, 0.7);
    float innerMask = smoothstep(innerEdge + 0.03, innerEdge - 0.03, r);

    vec3 outerCol = mix(vec3(0.93, 0.56, 0.06), vec3(0.99, 0.83, 0.20), smoothstep(0.32, outerEdge, r));
    vec3 innerCol = mix(vec3(0.85, 0.36, 0.05), vec3(0.99, 0.70, 0.12), smoothstep(0.14, innerEdge, r));

    float coreMask = smoothstep(0.20, 0.14, r);
    vec3 coreCol = vec3(0.56, 0.22, 0.04);

    flowerColor = mix(outerCol, innerCol, innerMask * 0.9);
    flowerColor = mix(flowerColor, coreCol, coreMask);
    flowerAlpha = max(outerMask, innerMask);
  } else if (speciesId == SPECIES_LILAC) {
    float wave = 0.5 + 0.5 * cos(angle * 6.0);
    float edge = 0.46 + 0.44 * pow(wave, 0.85);
    float petalMask = smoothstep(edge + 0.03, edge - 0.03, r);

    vec3 deepLilac = vec3(0.46, 0.27, 0.72);
    vec3 midLilac  = vec3(0.73, 0.58, 0.94);
    vec3 tipLilac  = vec3(0.91, 0.85, 0.99);

    vec3 petalCol = mix(deepLilac, midLilac, smoothstep(0.14, 0.58, r));
    petalCol = mix(petalCol, tipLilac, smoothstep(0.56, edge, r) * 0.75);
    float midrib = smoothstep(0.85, 1.0, wave) * 0.1;
    petalCol += vec3(0.14, 0.10, 0.18) * midrib;

    float coreMask = smoothstep(0.20, 0.12, r);
    float star = smoothstep(0.24, 0.08, r) * pow(0.5 + 0.5 * cos(angle * 12.0), 3.0);
    vec3 coreCol = vec3(0.97, 0.92, 0.65);

    flowerColor = mix(petalCol, coreCol, max(coreMask * 0.85, star * 0.65));
    flowerAlpha = max(petalMask, coreMask);
  } else if (speciesId == SPECIES_POPPY) {
    float w5 = 0.5 + 0.5 * cos(angle * 5.0);
    float ruffle = 0.04 * sin(angle * 15.0 + vSeed * 19.0);
    float edge = 0.66 + 0.22 * pow(w5, 0.6) + ruffle;
    float petalMask = smoothstep(edge + 0.03, edge - 0.03, r);

    float velvet = 0.90 + 0.10 * sin(angle * 5.0 + 1.1);
    vec3 deepRed = vec3(0.52, 0.04, 0.05);
    vec3 scarlet = vec3(0.89, 0.14, 0.11);
    vec3 brightEdge = vec3(0.98, 0.30, 0.18);

    vec3 petalCol = mix(deepRed, scarlet, smoothstep(0.18, 0.56, r));
    petalCol = mix(petalCol, brightEdge, smoothstep(0.58, edge, r) * 0.65);
    petalCol *= velvet;

    float darkCore = smoothstep(0.24, 0.18, r);
    float ring = smoothstep(0.035, 0.0, abs(r - 0.20)) * (0.5 + 0.5 * cos(angle * 18.0));
    vec3 coreCol = vec3(0.09, 0.07, 0.08);

    flowerColor = mix(petalCol, coreCol, darkCore);
    flowerColor = mix(flowerColor, vec3(0.32, 0.28, 0.20), ring * 0.55);
    flowerAlpha = max(petalMask, darkCore);
  } else {
    sampleForgetMeNotBlossom(p - vec2(-0.26, 0.20), vSeed * 6.0, flowerAlpha, flowerColor);
    sampleForgetMeNotBlossom(p - vec2(0.28, 0.14), vSeed * 9.0 + 1.1, flowerAlpha, flowerColor);
    sampleForgetMeNotBlossom(p - vec2(0.02, -0.24), vSeed * 4.0 + 2.3, flowerAlpha, flowerColor);
  }

  float lightFactor = mix(0.62, 1.06, vSun);
  vec3 tintShadow = mix(vec3(0.86, 0.93, 0.96), vec3(1.03, 1.01, 0.96), vSun);
  flowerColor *= lightFactor * tintShadow;

  vec3 shadowColor = vec3(0.05, 0.14, 0.04);
  float finalAlpha = max(flowerAlpha, shadowMask * (1.0 - flowerAlpha));
  vec3 finalColor = mix(shadowColor, flowerColor, flowerAlpha);

  if (finalAlpha < 0.02) {
    discard;
  }

  fragColor = vec4(finalColor, finalAlpha);
}

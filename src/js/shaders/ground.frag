#version 300 es
precision highp float;

#include "./common/meadow-env.glsl"

in vec2 vUv;

uniform float uTime;
uniform sampler2D uCutMask;
uniform vec2 uMaskTexel;
uniform float uCutScale;
uniform float uWetness;
uniform vec3 uSunTint;
uniform vec3 uShadowTint;

out vec4 fragColor;

void main() {
  float cut = texture(uCutMask, vUv).r * uCutScale;

  float cutN = texture(uCutMask, vUv + vec2(0.0, uMaskTexel.y * 2.5)).r * uCutScale;
  float cutS = texture(uCutMask, vUv - vec2(0.0, uMaskTexel.y * 2.5)).r * uCutScale;
  float cutE = texture(uCutMask, vUv + vec2(uMaskTexel.x * 2.5, 0.0)).r * uCutScale;
  float cutW = texture(uCutMask, vUv - vec2(uMaskTexel.x * 2.5, 0.0)).r * uCutScale;
  float neighborAvg = (cutN + cutS + cutE + cutW) * 0.25;
  float rimShadow = smoothstep(0.02, 0.42, cut - neighborAvg * 0.88) * cut;

  float sun = sampleCanopyLight(vUv, uTime);
  float grain = valueNoise(vUv * vec2(170.0, 128.0));
  float microGrain = valueNoise(vUv * vec2(340.0, 256.0));
  float textureMix = grain * 0.65 + microGrain * 0.35;

  vec3 tallShadow = vec3(0.055, 0.175, 0.055) * uShadowTint;
  vec3 tallSun = vec3(0.29, 0.51, 0.14) * uSunTint;
  vec3 baseTall = mix(tallShadow, tallSun, sun);
  baseTall *= 0.86 + textureMix * 0.28;

  vec3 cutShadow = vec3(0.30, 0.44, 0.17) * uShadowTint;
  vec3 cutSun = vec3(0.84, 0.89, 0.56) * uSunTint;
  vec3 baseCut = mix(cutShadow, cutSun, sun);
  baseCut *= 0.90 + textureMix * 0.20;
  baseCut *= 1.0 - rimShadow * 0.28;

  vec3 color = mix(baseTall, baseCut, smoothstep(0.08, 0.65, cut));
  color *= mix(vec3(1.0), vec3(0.72, 0.82, 0.76), uWetness);

  // Recess ground alpha slightly inside the border so blade tips alone form the outer silhouette.
  float edgeNoise = (fbm(vUv * 42.0) - 0.5) * 0.004;
  float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)) + edgeNoise;
  float alpha = smoothstep(0.001, 0.009, edgeDist);

  if (alpha < 0.01) {
    discard;
  }

  fragColor = vec4(color, alpha);
}

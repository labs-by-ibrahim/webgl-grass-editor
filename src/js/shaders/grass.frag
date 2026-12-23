#version 300 es
precision highp float;

in float vHeightFrac;
in float vSide;
in float vCut;
in float vSun;
in float vHighlight;
in vec3 vColorVar;
in float vRimOcclusion;
in float vWetness;

out vec4 fragColor;

void main() {
  vec3 shadowRoot = vec3(0.032, 0.145, 0.038);
  vec3 shadowMid  = vec3(0.075, 0.275, 0.072);
  vec3 shadowTip  = vec3(0.160, 0.415, 0.120);

  vec3 sunRoot = vec3(0.30, 0.54, 0.14);
  vec3 sunMid  = vec3(0.58, 0.81, 0.28);
  vec3 sunTip  = vec3(0.76, 0.91, 0.43);

  vec3 rootColor = mix(shadowRoot, sunRoot, vSun);
  vec3 midColor  = mix(shadowMid, sunMid, vSun);
  vec3 tipColor  = mix(shadowTip, sunTip, vSun);

  vec3 tallColor = vHeightFrac < 0.5
    ? mix(rootColor, midColor, vHeightFrac * 2.0)
    : mix(midColor, tipColor, (vHeightFrac - 0.5) * 2.0);

  tallColor *= 0.88 + vColorVar.x * 0.25;
  tallColor.g += (vColorVar.y - 0.5) * 0.06;
  tallColor.r += (vColorVar.z - 0.5) * 0.04 * vSun;

  vec3 cutShadow = vec3(0.36, 0.52, 0.20);
  vec3 cutSun    = vec3(0.86, 0.91, 0.57);
  vec3 cutColor  = mix(cutShadow, cutSun, vSun);
  cutColor *= mix(0.84, 1.06, vHeightFrac);
  cutColor *= 0.92 + vColorVar.x * 0.16;

  vec3 color = mix(tallColor, cutColor, vCut);
  color *= 1.0 - vRimOcclusion * (1.0 - vHeightFrac) * 0.26;
  color *= mix(vec3(1.0), vec3(0.78, 0.88, 0.82), vWetness);

  float ridge = 1.0 - abs(vSide) * 0.55;
  float sheen = smoothstep(0.55, 1.0, vHeightFrac) * vSun * (0.06 + vHighlight * 0.07) * ridge;
  float dewGlint = smoothstep(0.42, 1.0, vHeightFrac) * (0.35 + 0.65 * vSun) * vWetness * 0.13 * ridge;
  color += vec3(0.95, 0.99, 0.72) * sheen;
  color += vec3(0.88, 0.98, 0.95) * dewGlint;

  float alpha = smoothstep(1.0, 0.86, vHeightFrac) * 0.96 + 0.04;
  alpha *= 1.0 - smoothstep(0.75, 1.0, abs(vSide)) * 0.32;

  fragColor = vec4(color, alpha);
}

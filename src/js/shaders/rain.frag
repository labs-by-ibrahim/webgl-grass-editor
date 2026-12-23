#version 300 es
precision highp float;

in vec2 vLocal;
in float vIsSplash;
in float vPhaseFrac;
in float vSun;
in float vAlpha;

out vec4 fragColor;

void main() {
  if (vAlpha <= 0.005) {
    discard;
  }

  vec3 rainTint = mix(vec3(0.76, 0.86, 0.92), vec3(0.98, 1.0, 0.96), vSun);

  if (vIsSplash < 0.5) {
    float across = smoothstep(1.0, 0.12, abs(vLocal.x));
    float along = smoothstep(-1.0, 0.65, vLocal.y) * smoothstep(1.0, 0.78, vLocal.y);
    float alpha = across * along * vAlpha * mix(0.32, 0.58, vSun);
    if (alpha < 0.01) {
      discard;
    }
    fragColor = vec4(rainTint, alpha);
    return;
  }

  float r = length(vLocal);
  float ringRadius = mix(0.25, 0.88, vPhaseFrac);
  float ring = smoothstep(0.18, 0.0, abs(r - ringRadius));
  float mist = smoothstep(0.55, 0.0, r) * (1.0 - vPhaseFrac) * 0.45;
  float alpha = (ring * 0.72 + mist) * vAlpha * mix(0.28, 0.52, vSun);

  if (alpha < 0.01) {
    discard;
  }

  fragColor = vec4(rainTint, alpha);
}

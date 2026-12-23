#version 300 es
precision highp float;

in vec2 vLocal;
in float vGlow;
in float vWarmth;

out vec4 fragColor;

void main() {
  if (vGlow <= 0.005) {
    discard;
  }

  float r = length(vLocal);
  if (r > 1.0) {
    discard;
  }

  float core = smoothstep(0.26, 0.0, r);
  float innerHalo = exp(-r * r * 6.5);
  float outerHalo = exp(-r * r * 2.6) * 0.45;

  vec3 coreCol = vec3(1.0, 1.0, 0.84);
  vec3 haloCol = mix(vec3(0.62, 0.98, 0.30), vec3(1.0, 0.86, 0.28), vWarmth);

  vec3 color = mix(haloCol, coreCol, core);
  float alpha = clamp((core * 0.95 + innerHalo * 0.72 + outerHalo) * vGlow, 0.0, 1.0);

  if (alpha < 0.01) {
    discard;
  }

  fragColor = vec4(color, alpha);
}

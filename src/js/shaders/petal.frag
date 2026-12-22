#version 300 es
precision highp float;

in vec2 vLocal;
in vec4 vColor;
in float vAlpha;

out vec4 fragColor;

void main() {
  if (vAlpha < 0.01) {
    discard;
  }

  // vColor.a encodes particle shape (0 = petal, 1 = narrow grass clipping) to avoid an extra attribute.
  vec2 p = vLocal;
  p.x *= mix(1.35, 2.8, vColor.a);
  float dist = length(p - vec2(0.0, p.x * p.x * 0.18));
  float mask = smoothstep(0.92, 0.45, dist);

  if (mask < 0.02) {
    discard;
  }

  vec3 shaded = vColor.rgb * (0.90 + 0.14 * (1.0 - vLocal.y));
  fragColor = vec4(shaded, mask * vAlpha * 0.92);
}

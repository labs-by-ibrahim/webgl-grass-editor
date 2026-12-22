#version 300 es
precision highp float;

in vec2 position;
in vec2 uv;

uniform float uMargin;

out vec2 vUv;

void main() {
  vUv = uv;
  vec2 ndc = (uv * 2.0 - 1.0) * (1.0 - uMargin * 2.0);
  gl_Position = vec4(ndc, 0.95, 1.0);
}

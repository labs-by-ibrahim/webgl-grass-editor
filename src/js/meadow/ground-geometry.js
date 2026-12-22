import { Geometry } from "ogl";

export function createGroundGeometry(gl) {
  const position = new Float32Array([
    -1, -1,
     1, -1,
    -1,  1,
     1,  1,
  ]);
  const uv = new Float32Array([
    0, 0,
    1, 0,
    0, 1,
    1, 1,
  ]);
  const index = new Uint16Array([0, 1, 2, 2, 1, 3]);

  return new Geometry(gl, {
    position: { size: 2, data: position },
    uv: { size: 2, data: uv },
    index: { data: index },
  });
}

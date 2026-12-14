struct BakeUniforms {
  domain: vec2f,
}

@group(0) @binding(0) var<uniform> bake: BakeUniforms;

struct VertexOut {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(flat) materialId: u32,
}

@vertex
fn vertexMain(
  @location(0) positionUm: vec2f,
  @location(1) materialId: u32,
) -> VertexOut {
  var out: VertexOut;
  let clip = vec2f(
    positionUm.x / bake.domain.x * 2.0 - 1.0,
    1.0 - positionUm.y / bake.domain.y * 2.0,
  );
  out.position = vec4f(clip, 0.0, 1.0);
  out.materialId = materialId;
  return out;
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) u32 {
  return in.materialId;
}

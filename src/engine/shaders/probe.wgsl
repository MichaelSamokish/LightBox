struct ProbeUniforms {
  domain: vec2f,
  grid: vec2f,
}

struct ProbeConfig {
  points: array<vec2f, 8>,
  lines: array<vec4f, 4>,
  pointCount: u32,
  lineCount: u32,
}

@group(0) @binding(0) var uTex: texture_2d<f32>;
@group(0) @binding(1) var iTex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> probe: ProbeUniforms;
@group(0) @binding(3) var<storage, read> config: ProbeConfig;
@group(0) @binding(4) var<storage, read_write> samples: array<vec2f>;

const LINE_SAMPLES: u32 = 128u;
const POINT_SAMPLES: u32 = 8u;

fn toTexel(positionUm: vec2f) -> vec2i {
  let dims = vec2i(probe.grid);
  let uv = positionUm / probe.domain;
  let cell = vec2i(floor(uv * probe.grid));
  return clamp(cell, vec2i(0), dims - vec2i(1));
}

fn sampleField(positionUm: vec2f) -> vec2f {
  let cell = toTexel(positionUm);
  return vec2f(textureLoad(uTex, cell, 0).r, textureLoad(iTex, cell, 0).r);
}

@compute @workgroup_size(128)
fn main(@builtin(local_invocation_index) index: u32) {
  if (index < POINT_SAMPLES && index < config.pointCount) {
    samples[index] = sampleField(config.points[index]);
  }

  if (index < LINE_SAMPLES) {
    let t = (f32(index) + 0.5) / f32(LINE_SAMPLES);
    for (var lineIndex = 0u; lineIndex < config.lineCount; lineIndex = lineIndex + 1u) {
      let line = config.lines[lineIndex];
      let positionUm = mix(line.xy, line.zw, t);
      samples[POINT_SAMPLES + lineIndex * LINE_SAMPLES + index] = sampleField(positionUm);
    }
  }
}

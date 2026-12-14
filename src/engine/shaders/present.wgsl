struct ViewUniforms {
  gridSize: vec2f,
  canvasSize: vec2f,
  amplitudeGain: f32,
  intensityGain: f32,
  mode: u32,
  colormap: u32,
  debug: u32,
  pad0: f32,
  pad1: f32,
  pad2: f32,
  viewOrigin: vec2f,
  viewSize: vec2f,
}

struct Material {
  n: f32,
  absorption: f32,
  scattering: f32,
  wall: f32,
}

@group(0) @binding(0) var uTex: texture_2d<f32>;
@group(0) @binding(1) var iTex: texture_2d<f32>;
@group(0) @binding(2) var materialIdTex: texture_2d<u32>;
@group(0) @binding(3) var<uniform> view: ViewUniforms;
@group(0) @binding(4) var<storage, read> materials: array<Material>;

@vertex
fn vertexMain(@builtin(vertex_index) vertexIndex: u32) -> @builtin(position) vec4f {
  var corners = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  return vec4f(corners[vertexIndex], 0.0, 1.0);
}

fn sampleBilinear(tex: texture_2d<f32>, uv: vec2f) -> f32 {
  let dims = vec2i(textureDimensions(tex));
  let maxIndex = dims - vec2i(1);
  let pixel = uv * vec2f(dims) - vec2f(0.5);
  let base = vec2i(floor(pixel));
  let fraction = pixel - floor(pixel);
  let c00 = textureLoad(tex, clamp(base, vec2i(0), maxIndex), 0).r;
  let c10 = textureLoad(tex, clamp(base + vec2i(1, 0), vec2i(0), maxIndex), 0).r;
  let c01 = textureLoad(tex, clamp(base + vec2i(0, 1), vec2i(0), maxIndex), 0).r;
  let c11 = textureLoad(tex, clamp(base + vec2i(1, 1), vec2i(0), maxIndex), 0).r;
  return mix(
    mix(c00, c10, fraction.x),
    mix(c01, c11, fraction.x),
    fraction.y,
  );
}

fn negativeLow(map: u32) -> vec3f {
  if (map == 1u) {
    return vec3f(0.04, 0.01, 0.24);
  }
  if (map == 2u) {
    return vec3f(0.01, 0.05, 0.22);
  }
  return vec3f(0.01, 0.03, 0.18);
}

fn negativeHigh(map: u32) -> vec3f {
  if (map == 1u) {
    return vec3f(0.22, 0.08, 0.95);
  }
  if (map == 2u) {
    return vec3f(0.04, 0.35, 0.88);
  }
  return vec3f(0.03, 0.25, 0.90);
}

fn positiveLow(map: u32) -> vec3f {
  if (map == 1u) {
    return vec3f(0.30, 0.01, 0.12);
  }
  if (map == 2u) {
    return vec3f(0.28, 0.04, 0.01);
  }
  return vec3f(0.25, 0.01, 0.02);
}

fn positiveHigh(map: u32) -> vec3f {
  if (map == 1u) {
    return vec3f(0.95, 0.08, 0.34);
  }
  if (map == 2u) {
    return vec3f(1.0, 0.40, 0.03);
  }
  return vec3f(1.0, 0.12, 0.04);
}

fn intensityLow(map: u32) -> vec3f {
  return negativeLow(map);
}

fn intensityHigh(map: u32) -> vec3f {
  return positiveHigh(map);
}

fn materialIdAt(uv: vec2f) -> u32 {
  let dims = vec2u(textureDimensions(materialIdTex));
  let cell = vec2u(clamp(uv, vec2f(0.0), vec2f(1.0)) * vec2f(dims));
  let safe = min(cell, dims - vec2u(1));
  return textureLoad(materialIdTex, vec2i(safe), 0).x;
}

@fragment
fn fragmentMain(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let local = clamp(
    position.xy / max(view.canvasSize, vec2f(1.0, 1.0)),
    vec2f(0.0),
    vec2f(1.0),
  );
  let world = view.viewOrigin + local * view.viewSize;
  let uv = clamp(world / vec2f(20.0, 11.25), vec2f(0.0), vec2f(1.0));

  if (view.debug == 1u) {
    let id = materialIdAt(uv);
    if (id == 0u) {
      return vec4f(srgbEncode(vec3f(0.018, 0.022, 0.030)), 1.0);
    }
    let hash = fract(sin(f32(id) * 12.9898) * 43758.5453);
    let color = vec3f(
      0.22 + 0.74 * hash,
      0.18 + 0.74 * fract(hash * 7.13),
      0.22 + 0.74 * fract(hash * 3.71),
    );
    return vec4f(srgbEncode(color), 1.0);
  }

  if (view.debug == 2u) {
    let id = materialIdAt(uv);
    let wall = materials[id].wall;
    let color = select(vec3f(0.025, 0.04, 0.075), vec3f(0.95, 0.22, 0.10), wall > 0.5);
    return vec4f(srgbEncode(color), 1.0);
  }

  if (view.mode == 1u) {
    let raw = max(sampleBilinear(iTex, uv), 0.0);
    let intensity = clamp(raw * view.intensityGain, 0.0, 1.0);
    let gradient = pow(intensity, 0.6);
    let color = mix(
      intensityLow(view.colormap),
      intensityHigh(view.colormap),
      gradient,
    );
    let alpha = smoothstep(0.015, 0.55, intensity);
    return vec4f(srgbEncode(color * alpha), alpha);
  }

  let value = sampleBilinear(uTex, uv);
  let intensity = clamp(abs(value) * view.amplitudeGain, 0.0, 1.0);
  let gradient = pow(intensity, 0.6);
  let positive = value >= 0.0;
  let low = select(negativeLow(view.colormap), positiveLow(view.colormap), positive);
  let high = select(negativeHigh(view.colormap), positiveHigh(view.colormap), positive);
  let color = mix(low, high, gradient);
  let alpha = smoothstep(0.015, 0.55, intensity);
  return vec4f(srgbEncode(color * alpha), alpha);
}

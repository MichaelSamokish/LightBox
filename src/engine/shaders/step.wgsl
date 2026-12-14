struct SimUniforms {
  gridSize: vec2f,
  dxUm: f32,
  timeRef: f32,
  s0: f32,
  stepPerRef: f32,
  damping: f32,
  spongeGain: f32,
  spongeWidth: f32,
  intensityAlpha: f32,
  scatterScale: f32,
  sourceDrive: f32,
  sourceCount: u32,
  materialCount: u32,
  pad0: f32,
  pad1: f32,
}

struct Material {
  n: f32,
  absorption: f32,
  scattering: f32,
  wall: f32,
}

struct Source {
  pos: vec2f,
  dir: vec2f,
  sigma: f32,
  amplitude: f32,
  phase: f32,
  wavelength: f32,
  kind: f32,
  pad0: f32,
  pad1: f32,
  pad2: f32,
}

@group(0) @binding(0) var uCur: texture_2d<f32>;
@group(0) @binding(1) var uPrev: texture_2d<f32>;
@group(0) @binding(2) var iCur: texture_2d<f32>;
@group(0) @binding(3) var materialIdTex: texture_2d<u32>;
@group(0) @binding(4) var noiseTex: texture_2d<f32>;
@group(0) @binding(5) var noiseSampler: sampler;
@group(0) @binding(6) var<uniform> sim: SimUniforms;
@group(0) @binding(7) var<storage, read> materials: array<Material>;
@group(0) @binding(8) var<storage, read> sources: array<Source>;
@group(0) @binding(9) var uOut: texture_storage_2d<r32float, write>;
@group(0) @binding(10) var iOut: texture_storage_2d<r32float, write>;

fn fetchU(tex: texture_2d<f32>, coord: vec2i) -> f32 {
  let dims = vec2i(textureDimensions(tex));
  let clamped = clamp(coord, vec2i(0), dims - vec2i(1));
  return textureLoad(tex, clamped, 0).r;
}

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let dims = vec2u(sim.gridSize);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }

  let coord = vec2i(gid.xy);
  let center = textureLoad(uCur, coord, 0).r;
  let previous = textureLoad(uPrev, coord, 0).r;
  let left = fetchU(uCur, coord + vec2i(-1, 0));
  let right = fetchU(uCur, coord + vec2i(1, 0));
  let up = fetchU(uCur, coord + vec2i(0, -1));
  let down = fetchU(uCur, coord + vec2i(0, 1));
  let laplacian = left + right + up + down - 4.0 * center;

  let materialIndex = textureLoad(materialIdTex, coord, 0).x;
  let material = materials[materialIndex];
  let positionUm = (vec2f(gid.xy) + 0.5) * sim.dxUm;

  var refractive = material.n;
  if (material.scattering > 0.0) {
    let noise = textureSampleLevel(
      noiseTex,
      noiseSampler,
      positionUm / max(sim.scatterScale, 0.001),
      0.0,
    ).r;
    refractive = refractive * (1.0 + material.scattering * (noise - 0.5));
  }
  // Keep the Courant number inside the stable 2D limit even with extreme scattering.
  refractive = clamp(refractive, 0.75, 8.0);
  let waveSpeed = sim.s0 / refractive;
  let s2 = waveSpeed * waveSpeed;

  let marginX = max(sim.spongeWidth * sim.gridSize.x, 1.0);
  let marginY = max(sim.spongeWidth * sim.gridSize.y, 1.0);
  let cellX = f32(gid.x) + 0.5;
  let cellY = f32(gid.y) + 0.5;
  let edgeX = min(cellX, sim.gridSize.x - cellX) / marginX;
  let edgeY = min(cellY, sim.gridSize.y - cellY) / marginY;
  let edge = clamp(min(edgeX, edgeY), 0.0, 1.0);
  let sponge = sim.spongeGain * (1.0 - edge) * (1.0 - edge);

  var drive = 0.0;
  for (var i = 0u; i < sim.sourceCount; i = i + 1u) {
    let source = sources[i];
    let sigma = max(source.sigma, 1e-4);
    var shape = 0.0;
    if (source.kind < 0.5) {
      let d = length(positionUm - source.pos);
      if (d < sigma * 3.5) {
        shape = exp(-(d * d) / (2.0 * sigma * sigma));
      }
    } else {
      let fallback = vec2f(1.0, 0.0);
      let dir = normalize(select(source.dir, fallback, length(source.dir) < 1e-6));
      let d = abs(dot(positionUm - source.pos, dir));
      if (d < sigma * 3.5) {
        shape = exp(-(d * d) / (2.0 * sigma * sigma));
      }
    }
    if (shape > 1e-4) {
      let cycles = sim.timeRef * (REFERENCE_WAVELENGTH_NM / source.wavelength)
        + source.phase / TAU;
      drive = drive + source.amplitude * shape * sin(TAU * fract(cycles));
    }
  }

  let damping = min(
    sim.damping + material.absorption * sim.stepPerRef + sponge,
    0.5,
  );
  let next = 2.0 * center - previous + s2 * laplacian
    - damping * (center - previous)
    + sim.sourceDrive * drive;

  let intensity = mix(
    textureLoad(iCur, coord, 0).r,
    center * center,
    sim.intensityAlpha,
  );

  let stored = select(next, 0.0, material.wall > 0.5);
  textureStore(uOut, coord, vec4f(stored, 0.0, 0.0, 1.0));
  textureStore(iOut, coord, vec4f(intensity, 0.0, 0.0, 1.0));
}

// Shared WGSL helpers. Concatenated in front of shaders that need them.

const TAU: f32 = 6.283185307179586;
const REFERENCE_WAVELENGTH_NM: f32 = 540.0;

fn srgbEncode(linear: vec3f) -> vec3f {
  let c = clamp(linear, vec3f(0.0), vec3f(1.0));
  let low = c * 12.92;
  let high = 1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055;
  return select(high, low, c <= vec3f(0.0031308));
}

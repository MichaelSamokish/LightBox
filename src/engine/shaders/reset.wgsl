@group(0) @binding(0) var field: texture_storage_2d<r32float, write>;

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) gid: vec3u) {
  let dims = textureDimensions(field);
  if (gid.x >= dims.x || gid.y >= dims.y) {
    return;
  }
  textureStore(field, gid.xy, vec4f(0.0, 0.0, 0.0, 1.0));
}

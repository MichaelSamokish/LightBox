import {
  DAMPING_SCALE,
  DOMAIN_HEIGHT_UM,
  DOMAIN_WIDTH_UM,
  MATERIAL_SLOTS,
  MAX_PROBE_LINES,
  MAX_SOURCES,
  PROBE_LINE_SAMPLES,
  PROBE_POINT_COUNT,
  SOURCE_DRIVE,
  SPONGE_FRACTION,
  SPONGE_GAIN,
  STEP_PER_REFERENCE,
  courant,
  dxUm,
  resolveViewRect,
} from './config'
import type {
  Colormap,
  DebugView,
  Material,
  ProbeSet,
  ResolutionPreset,
  SimParams,
  Source,
  ViewMode,
  ViewParams,
} from './types'

export const STEP_UBO_BYTES = 64
export const STEP_SLOT_BYTES = 256
export const VIEW_UBO_BYTES = 64
export const BAKE_UBO_BYTES = 16
export const PROBE_UBO_BYTES = 16
export const MATERIAL_STRIDE = 16
export const SOURCE_STRIDE = 48
export const SOURCE_FLOATS = SOURCE_STRIDE / 4
export const PROBE_CONFIG_BYTES = 144
export const PROBE_OUTPUT_FLOATS =
  PROBE_POINT_COUNT * 2 + MAX_PROBE_LINES * PROBE_LINE_SAMPLES * 2
export const PROBE_OUTPUT_BYTES = PROBE_OUTPUT_FLOATS * 4

const MODE_IDS: Record<ViewMode, number> = { amplitude: 0, intensity: 1 }
const COLORMAP_IDS: Record<Colormap, number> = { ocean: 0, violet: 1, thermal: 2 }
const DEBUG_IDS: Record<DebugView, number> = { off: 0, materials: 1, walls: 2 }

export interface StepUniformArgs {
  gridWidth: number
  gridHeight: number
  preset: ResolutionPreset
  timeRef: number
  params: SimParams
  sourceCount: number
}

export function writeStepUniforms(
  f32: Float32Array,
  u32: Uint32Array,
  slot: number,
  args: StepUniformArgs,
): void {
  const base = slot * (STEP_SLOT_BYTES / 4)
  const step = STEP_PER_REFERENCE
  f32[base + 0] = args.gridWidth
  f32[base + 1] = args.gridHeight
  f32[base + 2] = dxUm(args.preset)
  f32[base + 3] = args.timeRef
  f32[base + 4] = courant(args.preset)
  f32[base + 5] = step
  f32[base + 6] = args.params.damping * step * DAMPING_SCALE
  f32[base + 7] = SPONGE_GAIN * step
  f32[base + 8] = SPONGE_FRACTION
  f32[base + 9] = step / 4
  f32[base + 10] = Math.max(args.params.scatterScale, 0.01)
  f32[base + 11] = SOURCE_DRIVE * courant(args.preset)
  u32[base + 12] = args.sourceCount
  u32[base + 13] = MATERIAL_SLOTS
  f32[base + 14] = 0
  f32[base + 15] = 0
}

export interface ViewUniformArgs {
  gridWidth: number
  gridHeight: number
  canvasWidth: number
  canvasHeight: number
  view: ViewParams
}

export function writeViewUniforms(
  f32: Float32Array,
  u32: Uint32Array,
  args: ViewUniformArgs,
): void {
  const view = args.view
  const rect = resolveViewRect(view.zoom, view.center)
  f32[0] = args.gridWidth
  f32[1] = args.gridHeight
  f32[2] = args.canvasWidth
  f32[3] = args.canvasHeight
  f32[4] = Math.max(view.amplitudeGain, 0.001)
  f32[5] = Math.max(view.intensityGain, 0.001)
  u32[6] = MODE_IDS[view.mode] ?? 0
  u32[7] = COLORMAP_IDS[view.colormap] ?? 0
  u32[8] = DEBUG_IDS[view.debug ?? 'off'] ?? 0
  f32[9] = 0
  f32[10] = 0
  f32[11] = 0
  f32[12] = rect.x
  f32[13] = rect.y
  f32[14] = rect.width
  f32[15] = rect.height
}

export function writeMaterialLut(f32: Float32Array, materials: Material[]): void {
  const byId = new Map<number, Material>()
  for (const material of materials) {
    const id = Math.round(material.id)
    if (id > 0 && id < MATERIAL_SLOTS) {
      byId.set(id, material)
    }
  }

  for (let id = 0; id < MATERIAL_SLOTS; id++) {
    const base = id * (MATERIAL_STRIDE / 4)
    const material = id === 0 ? null : byId.get(id)
    if (!material) {
      f32[base + 0] = 1
      f32[base + 1] = 0
      f32[base + 2] = 0
      f32[base + 3] = 0
      continue
    }
    f32[base + 0] = Math.max(material.refractiveIndex, 0.75)
    f32[base + 1] = Math.max(material.absorption, 0)
    f32[base + 2] = Math.min(Math.max(material.scattering, 0), 1)
    f32[base + 3] = material.wall ? 1 : 0
  }
}

export function writeSources(f32: Float32Array, sources: Source[]): number {
  const count = Math.min(sources.length, MAX_SOURCES)
  for (let i = 0; i < MAX_SOURCES; i++) {
    const base = i * SOURCE_FLOATS
    const source = i < count ? sources[i] : null
    if (!source) {
      f32.fill(0, base, base + SOURCE_FLOATS)
      f32[base + 2] = 1
      f32[base + 7] = 540
      continue
    }
    const dir = source.direction ?? { x: 1, y: 0 }
    const dirLength = Math.hypot(dir.x, dir.y) || 1
    f32[base + 0] = source.position.x
    f32[base + 1] = source.position.y
    f32[base + 2] = dir.x / dirLength
    f32[base + 3] = dir.y / dirLength
    f32[base + 4] = Math.max(source.sigma, 1e-3)
    f32[base + 5] = source.amplitude
    f32[base + 6] = source.phase
    f32[base + 7] = Math.min(Math.max(source.wavelengthNm, 1), 2000)
    f32[base + 8] = source.type === 'plane' ? 1 : 0
    f32[base + 9] = 0
    f32[base + 10] = 0
    f32[base + 11] = 0
  }
  return count
}

export function writeProbeConfig(
  f32: Float32Array,
  u32: Uint32Array,
  probes: ProbeSet,
): { pointCount: number; lineCount: number } {
  f32.fill(0)
  const points = (probes.points ?? []).slice(0, PROBE_POINT_COUNT)
  const lines = (probes.lines ?? []).slice(0, MAX_PROBE_LINES)

  points.forEach((point, index) => {
    f32[index * 2 + 0] = point.position.x
    f32[index * 2 + 1] = point.position.y
  })

  lines.forEach((line, index) => {
    const base = PROBE_POINT_COUNT * 2 + index * 4
    f32[base + 0] = line.from.x
    f32[base + 1] = line.from.y
    f32[base + 2] = line.to.x
    f32[base + 3] = line.to.y
  })

  const pointCount = points.length
  const lineCount = lines.length
  // points: 8 * vec2f = 64 B, lines: 4 * vec4f = 64 B, counts follow at 128 B.
  u32[32] = pointCount
  u32[33] = lineCount
  return { pointCount, lineCount }
}

export function defaultSimParams(): SimParams {
  return { speed: 1, damping: 0.2, scatterScale: 6 }
}

export function defaultViewParams(): ViewParams {
  return {
    mode: 'amplitude',
    colormap: 'ocean',
    amplitudeGain: 5,
    intensityGain: 6,
    debug: 'off',
    zoom: 1,
    center: { x: DOMAIN_WIDTH_UM / 2, y: DOMAIN_HEIGHT_UM / 2 },
  }
}

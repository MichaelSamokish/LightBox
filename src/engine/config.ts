import type { ResolutionPreset, Vec2 } from './types'

/** Simulation domain, µm. 16:9. */
export const DOMAIN_WIDTH_UM = 20
export const DOMAIN_HEIGHT_UM = 11.25
export const DOMAIN_ASPECT = DOMAIN_WIDTH_UM / DOMAIN_HEIGHT_UM
export const MAX_ZOOM = 16

/** Vacuum speed of light, m/s. */
export const SPEED_OF_LIGHT = 299_792_458

/** All time constants are calibrated against the 540 nm reference. */
export const REFERENCE_WAVELENGTH_NM = 540
export const REFERENCE_PERIOD_S = (REFERENCE_WAVELENGTH_NM * 1e-9) / SPEED_OF_LIGHT

export const MATERIAL_SLOTS = 256
export const MAX_MATERIAL_ID = 255
export const MAX_SOURCES = 16

export const PROBE_POINT_COUNT = 8
export const MAX_PROBE_LINES = 4
export const PROBE_LINE_SAMPLES = 128
export const PROBE_INTERVAL_FRAMES = 6

/** Absorbing boundary layer as a fraction of the grid on each side. */
export const SPONGE_FRACTION = 0.08
/** Peak sponge damping in units of 1 / T_ref. */
export const SPONGE_GAIN = 3
/** Scales the damping slider into 1 / T_ref units. */
export const DAMPING_SCALE = 0.25
/** Source drive in field units per amplitude unit per step, at CFL = 1. */
export const SOURCE_DRIVE = 0.0025

export const MAX_STEPS_PER_FRAME = 12
/** Above this smoothed frame time the engine dilates time instead of stuttering. */
export const ADAPTIVE_FRAME_MS = 50
export const MAX_DPR = 2
export const STATS_INTERVAL_MS = 200

export const RESOLUTIONS: Record<ResolutionPreset, { width: number; height: number }> = {
  '720p': { width: 1280, height: 720 },
  '1080p': { width: 1920, height: 1080 },
  '1440p': { width: 2560, height: 1440 },
  '4k': { width: 3840, height: 2160 },
}

export const RESOLUTION_ORDER: ResolutionPreset[] = ['720p', '1080p', '1440p', '4k']

const DX_4K_UM = DOMAIN_WIDTH_UM / RESOLUTIONS['4k'].width

/** One physical time step, calibrated so 4K sits at CFL = 0.5. */
export const SIM_DT = (0.5 * DX_4K_UM * 1e-6) / SPEED_OF_LIGHT

/** Steps per reference period, identical on every preset (~207). */
export const STEPS_PER_REFERENCE_PERIOD = REFERENCE_PERIOD_S / SIM_DT

/** Physical time per step expressed in reference periods. */
export const STEP_PER_REFERENCE = SIM_DT / REFERENCE_PERIOD_S

export function resolutionSize(preset: ResolutionPreset): { width: number; height: number } {
  return RESOLUTIONS[preset]
}

export function dxUm(preset: ResolutionPreset): number {
  return DOMAIN_WIDTH_UM / RESOLUTIONS[preset].width
}

/** Courant number in vacuum: c0 * dt / dx. */
export function courant(preset: ResolutionPreset): number {
  return (SPEED_OF_LIGHT * SIM_DT) / (dxUm(preset) * 1e-6)
}

export interface ViewRect {
  x: number
  y: number
  width: number
  height: number
}

export function clampViewCenter(zoom: number, center: Vec2): Vec2 {
  const z = Math.min(Math.max(zoom, 1), MAX_ZOOM)
  const halfWidth = DOMAIN_WIDTH_UM / (2 * z)
  const halfHeight = DOMAIN_HEIGHT_UM / (2 * z)
  return {
    x: Math.min(Math.max(center.x, halfWidth), DOMAIN_WIDTH_UM - halfWidth),
    y: Math.min(Math.max(center.y, halfHeight), DOMAIN_HEIGHT_UM - halfHeight),
  }
}

export function resolveViewRect(zoom: number, center: Vec2): ViewRect {
  const z = Math.min(Math.max(zoom, 1), MAX_ZOOM)
  const clamped = clampViewCenter(z, center)
  const width = DOMAIN_WIDTH_UM / z
  const height = DOMAIN_HEIGHT_UM / z
  return {
    x: clamped.x - width / 2,
    y: clamped.y - height / 2,
    width,
    height,
  }
}

/**
 * Scene and engine contract types.
 *
 * This module deliberately has no WebGPU imports so UI code can depend on it
 * without pulling engine runtime code into the bundle.
 */

export interface Vec2 {
  x: number
  y: number
}

export interface Material {
  /** 1..255. 0 is reserved for vacuum. */
  id: number
  name: string
  /** UI-only color, `#rrggbb`. */
  color: string
  /** Refractive index; n >= 1. */
  refractiveIndex: number
  /** Absorption in units of 1 / T_ref. */
  absorption: number
  /** 0..1 amplitude of noise modulation of n. */
  scattering: number
  /** Reflecting wall: u is forced to zero in these texels. */
  wall: boolean
}

export interface PolygonShape {
  id: string
  kind: 'polygon'
  points: Vec2[]
  materialId: number
  closed: true
}

export interface CircleShape {
  id: string
  kind: 'circle'
  center: Vec2
  radius: number
  /** Optional second radius, turns the circle into an ellipse. */
  radiusY?: number
  materialId: number
}

export interface TubeShape {
  id: string
  kind: 'tube'
  /** N + 1 nodes for N cubic segments. */
  nodes: Vec2[]
  /** Two Bezier control points per segment: 2N entries. */
  handles: Vec2[]
  /** Stroke width in µm. */
  width: number
  /** End caps: flat/butt or rounded. Defaults to rounded. */
  cap?: 'flat' | 'round'
  materialId: number
}

export interface ConcaveLensShape {
  id: string
  kind: 'concaveLens'
  center: Vec2
  /** Full vertical extent in µm. */
  height: number
  /** Thickness at the optical center in µm. */
  thickness: number
  /**
   * Signed surface sag in µm. Positive values bend both sides inward
   * (biconcave, thin center / thick edges); negative values bend them outward
   * (biconvex, thick center / thin edges); zero is a flat slab.
   */
  curvature: number
  materialId: number
}

export type Shape = PolygonShape | CircleShape | TubeShape | ConcaveLensShape

export interface Source {
  id: string
  type: 'point' | 'plane'
  /** Position in µm, top-left origin. */
  position: Vec2
  /** Plane normal for `type: 'plane'`; ignored for points. */
  direction?: Vec2
  /** Gaussian width in µm. */
  sigma: number
  amplitude: number
  /** Phase in radians. */
  phase: number
  /** 380..750 nm; every source has its own wavelength. */
  wavelengthNm: number
}

export interface SimParams {
  /** 1 = one reference period (540 nm) per second. */
  speed: number
  /** Global damping in units of 1 / T_ref. */
  damping: number
  /** Spatial scale of the noise field in µm. */
  scatterScale: number
}

export type ViewMode = 'amplitude' | 'intensity'
export type Colormap = 'ocean' | 'violet' | 'thermal'
export type DebugView = 'off' | 'materials' | 'walls'

export interface ViewParams {
  mode: ViewMode
  colormap: Colormap
  amplitudeGain: number
  intensityGain: number
  debug?: DebugView
  /** 1 = full domain visible, higher values zoom into `center`. */
  zoom: number
  /** Visible center in µm, clamped so the view stays inside the domain. */
  center: Vec2
}

export interface PointSensor {
  id: string
  kind: 'point'
  /** Short display name, e.g. "A". */
  name: string
  enabled: boolean
  position: Vec2
}

export interface LineSensor {
  id: string
  kind: 'line'
  /** Short display name, e.g. "B". */
  name: string
  enabled: boolean
  from: Vec2
  to: Vec2
}

/** A scene sensor: a single point probe or a sampled line probe. */
export type Sensor = PointSensor | LineSensor

export interface ProbePoint {
  id?: string
  position: Vec2
}

export interface ProbeLine {
  id?: string
  from: Vec2
  to: Vec2
}

export interface ProbeSet {
  points?: ProbePoint[]
  lines?: ProbeLine[]
}

/**
 * Flat probe readback.
 * `points` holds `[u0, i0, u1, i1, ...]` for up to 8 points.
 * Each `lines[n]` holds `[u0, i0, ..., u127, i127]`.
 */
export interface ProbeReadback {
  points: Float32Array
  lines: Float32Array[]
  pointCount: number
  lineCount: number
  timestamp: number
}

export type ResolutionPreset = '720p' | '1080p' | '1440p' | '4k'

export interface Stats {
  fps: number
  frameMs: number
  simMs: number
  bakeMs: number
  steps: number
  speedFactor: number
  resolution: ResolutionPreset
  width: number
  height: number
}

export type EngineErrorCode = 'unsupported' | 'init' | 'lost'

export class EngineError extends Error {
  readonly code: EngineErrorCode

  constructor(code: EngineErrorCode, message: string) {
    super(message)
    this.name = 'EngineError'
    this.code = code
  }
}

export interface EngineOptions {
  resolution?: ResolutionPreset
  autoplay?: boolean
  materials?: Material[]
  shapes?: Shape[]
  sources?: Source[]
  params?: Partial<SimParams>
  view?: Partial<ViewParams>
  probes?: ProbeSet
  onError?: (error: EngineError) => void
}

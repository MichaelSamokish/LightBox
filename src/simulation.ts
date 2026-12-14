import { computed, reactive, ref, shallowRef, watch } from 'vue'
import {
  DOMAIN_HEIGHT_UM,
  DOMAIN_WIDTH_UM,
  MAX_PROBE_LINES,
  MAX_SOURCES,
  MAX_ZOOM,
  PROBE_POINT_COUNT,
  RESOLUTION_ORDER,
  clampViewCenter,
} from './engine/config'
import { History, MAX_HISTORY_ACTIONS } from './history'
import type { MessageKey } from './i18n'
import type {
  CircleShape,
  ConcaveLensShape,
  LineSensor,
  Material,
  PointSensor,
  PolygonShape,
  ProbePoint,
  ProbeReadback,
  ProbeSet,
  ResolutionPreset,
  Sensor,
  Shape,
  SimParams,
  Source,
  Stats,
  TubeShape,
  Vec2,
  ViewParams,
} from './engine/types'
import type { WaveEngine } from './engine'

/** UI-facing editor state. The engine itself stays free of reactivity. */

export type ToolId =
  | 'select'
  | 'pan'
  | 'source'
  | 'planeSource'
  | 'sensorPoint'
  | 'sensorLine'
  | 'slit'
  | 'lens'
  | 'concaveLens'
  | 'circle'
  | 'triangle'
  | 'polygon'
  | 'tube'
  | 'barrier'
  | 'measure'
  | 'erase'

export interface Selection {
  kind: 'shape' | 'source' | 'sensor'
  id: string
}

export const playing = ref(false)
export const resolution = ref<ResolutionPreset>('1080p')
export const stats = shallowRef<Stats | null>(null)
export const probeReadback = shallowRef<ProbeReadback | null>(null)
export const engineRef = shallowRef<WaveEngine | null>(null)
export const activeTool = ref<ToolId>('select')
export const selection = ref<Selection | null>(null)
export const viewportFullscreen = ref(false)

function defaultSimParams(): SimParams {
  return {
    speed: 1,
    damping: 0.2,
    scatterScale: 6,
  }
}

function defaultViewParams(): ViewParams {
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

function defaultMaterials(): Material[] {
  return [
    {
      id: 1,
      name: 'Wall',
      color: '#ff7a59',
      refractiveIndex: 1,
      absorption: 0,
      scattering: 0,
      wall: true,
    },
    {
      id: 2,
      name: 'Glass',
      color: '#7dd3fc',
      refractiveIndex: 1.55,
      absorption: 0.05,
      scattering: 0,
      wall: false,
    },
    {
      id: 3,
      name: 'Fog',
      color: '#c4b5fd',
      refractiveIndex: 1.12,
      absorption: 0.4,
      scattering: 0.35,
      wall: false,
    },
    {
      id: 4,
      name: 'Guide',
      color: '#facc15',
      refractiveIndex: 2.05,
      absorption: 0.02,
      scattering: 0,
      wall: false,
    },
  ]
}

export const simParams = reactive<SimParams>(defaultSimParams())

export const viewParams = reactive<ViewParams>(defaultViewParams())

export const materials = reactive<Material[]>(defaultMaterials())

export const shapes = reactive<Shape[]>([])

export const sources = reactive<Source[]>([])

export const sensors = reactive<Sensor[]>([])

let idCounter = 1

function nextId(prefix: string): string {
  return `${prefix}-${idCounter++}`
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function materialIdByName(name: string, fallback: number): number {
  return materials.find((material) => material.name === name)?.id ?? fallback
}

function cloneShape(shape: Shape): Shape {
  if (shape.kind === 'polygon') {
    return { ...shape, points: shape.points.map((point) => ({ ...point })) }
  }
  if (shape.kind === 'circle' || shape.kind === 'concaveLens') {
    return { ...shape, center: { ...shape.center } }
  }
  return {
    ...shape,
    nodes: shape.nodes.map((point) => ({ ...point })),
    handles: shape.handles.map((point) => ({ ...point })),
  }
}

function cloneSource(source: Source): Source {
  return {
    ...source,
    position: { ...source.position },
    direction: source.direction ? { ...source.direction } : undefined,
  }
}

function cloneSensor(sensor: Sensor): Sensor {
  if (sensor.kind === 'point') {
    return { ...sensor, position: { ...sensor.position } }
  }
  return {
    ...sensor,
    from: { ...sensor.from },
    to: { ...sensor.to },
  }
}

function cloneMaterial(material: Material): Material {
  return { ...material }
}

export function shapesSnapshot(): Shape[] {
  return shapes.map(cloneShape)
}

export function sourcesSnapshot(): Source[] {
  return sources.map(cloneSource)
}

export function sensorsSnapshot(): Sensor[] {
  return sensors.map(cloneSensor)
}

export function materialsSnapshot(): Material[] {
  return materials.map(cloneMaterial)
}

interface SceneSnapshot {
  shapes: Shape[]
  sources: Source[]
  sensors: Sensor[]
  materials: Material[]
  idCounter: number
}

function createSceneSnapshot(): SceneSnapshot {
  return {
    shapes: shapesSnapshot(),
    sources: sourcesSnapshot(),
    sensors: sensorsSnapshot(),
    materials: materialsSnapshot(),
    idCounter,
  }
}

function restoreSceneSnapshot(snapshot: SceneSnapshot): void {
  shapes.splice(0, shapes.length, ...snapshot.shapes.map(cloneShape))
  sources.splice(0, sources.length, ...snapshot.sources.map(cloneSource))
  sensors.splice(0, sensors.length, ...snapshot.sensors.map(cloneSensor))
  materials.splice(0, materials.length, ...snapshot.materials.map(cloneMaterial))
  idCounter = snapshot.idCounter

  const current = selection.value
  if (!current) {
    return
  }
  const exists =
    current.kind === 'shape'
      ? shapes.some((shape) => shape.id === current.id)
      : current.kind === 'source'
        ? sources.some((source) => source.id === current.id)
        : sensors.some((sensor) => sensor.id === current.id)
  if (!exists) {
    selection.value = null
  }
}

const history = new History<SceneSnapshot, MessageKey>(
  MAX_HISTORY_ACTIONS,
  createSceneSnapshot(),
)

/** Bumped on every history change so Vue computeds can track the plain class. */
export const historyVersion = ref(0)

export const historyActions = computed(() => {
  void historyVersion.value
  return history.actions
})

export const historyAtInitial = computed(() => {
  void historyVersion.value
  return history.atInitial
})

export const canUndo = computed(() => {
  void historyVersion.value
  return history.canUndo
})

export const canRedo = computed(() => {
  void historyVersion.value
  return history.canRedo
})

function applyHistorySnapshot(snapshot: SceneSnapshot): void {
  restoreSceneSnapshot(snapshot)
  historyVersion.value += 1
}

export function recordAction(label: MessageKey): void {
  history.record(label, createSceneSnapshot())
  historyVersion.value += 1
}

export function undoAction(): void {
  const snapshot = history.undo()
  if (snapshot) {
    applyHistorySnapshot(snapshot)
  }
}

export function redoAction(): void {
  const snapshot = history.redo()
  if (snapshot) {
    applyHistorySnapshot(snapshot)
  }
}

export function jumpToHistoryAction(index: number): void {
  const snapshot = history.jumpToAction(index)
  if (snapshot) {
    applyHistorySnapshot(snapshot)
  }
}

export function jumpToHistoryStart(): void {
  const snapshot = history.jumpToInitial()
  if (snapshot) {
    applyHistorySnapshot(snapshot)
  }
}

const PROJECT_FORMAT = 'lightbox-project'
const PROJECT_VERSION = 1

interface ProjectFile {
  format: string
  version: number
  resolution: ResolutionPreset
  simParams: SimParams
  viewParams: ViewParams
  materials: Material[]
  shapes: Shape[]
  sources: Source[]
  sensors: Sensor[]
}

function projectFile(): ProjectFile {
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    resolution: resolution.value,
    simParams: { ...simParams },
    viewParams: { ...viewParams, center: { ...viewParams.center } },
    materials: materialsSnapshot(),
    shapes: shapesSnapshot(),
    sources: sourcesSnapshot(),
    sensors: sensorsSnapshot(),
  }
}

export function serializeProject(): string {
  return JSON.stringify(projectFile(), null, 2)
}

const savedProjectKey = ref(serializeProject())
export const projectDirty = ref(false)
const currentProjectKey = computed(() => serializeProject())

watch(currentProjectKey, (key) => {
  projectDirty.value = key !== savedProjectKey.value
})

export function markProjectSaved(json = serializeProject()): void {
  savedProjectKey.value = json
  projectDirty.value = false
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requireRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error(`Invalid ${label}`)
  }
  return value
}

function readString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Invalid ${label}`)
  }
  return value
}

function readNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Invalid ${label}`)
  }
  return value
}

function readFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function readVec2(value: unknown, label: string): Vec2 {
  const record = requireRecord(value, label)
  return {
    x: readNumber(record.x, `${label}.x`),
    y: readNumber(record.y, `${label}.y`),
  }
}

function readVec2List(value: unknown, label: string): Vec2[] {
  if (!Array.isArray(value)) {
    throw new Error(`Invalid ${label}`)
  }
  return value.map((item, index) => readVec2(item, `${label}[${index}]`))
}

function parseSimParams(value: unknown): SimParams {
  const defaults = defaultSimParams()
  if (!isRecord(value)) {
    return defaults
  }
  return {
    speed: readFiniteNumber(value.speed, defaults.speed),
    damping: readFiniteNumber(value.damping, defaults.damping),
    scatterScale: readFiniteNumber(value.scatterScale, defaults.scatterScale),
  }
}

function parseViewParams(value: unknown): ViewParams {
  const defaults = defaultViewParams()
  if (!isRecord(value)) {
    return defaults
  }
  const mode = value.mode === 'intensity' ? 'intensity' : 'amplitude'
  const colormap =
    value.colormap === 'violet' || value.colormap === 'thermal'
      ? value.colormap
      : 'ocean'
  const debug =
    value.debug === 'materials' || value.debug === 'walls' ? value.debug : 'off'
  const zoom = clamp(readFiniteNumber(value.zoom, defaults.zoom), 1, MAX_ZOOM)
  const centerX = isRecord(value.center)
    ? readFiniteNumber(value.center.x, defaults.center.x)
    : defaults.center.x
  const centerY = isRecord(value.center)
    ? readFiniteNumber(value.center.y, defaults.center.y)
    : defaults.center.y
  const center = clampViewCenter(zoom, { x: centerX, y: centerY })
  return {
    mode,
    colormap,
    amplitudeGain: readFiniteNumber(value.amplitudeGain, defaults.amplitudeGain),
    intensityGain: readFiniteNumber(value.intensityGain, defaults.intensityGain),
    debug,
    zoom,
    center,
  }
}

function parseMaterial(value: unknown, index: number): Material {
  const record = requireRecord(value, `materials[${index}]`)
  const id = readNumber(record.id, `materials[${index}].id`)
  if (!Number.isInteger(id) || id < 1 || id > 255) {
    throw new Error(`Invalid materials[${index}].id`)
  }
  return {
    id,
    name:
      typeof record.name === 'string' && record.name.length > 0
        ? record.name
        : `Material ${id}`,
    color: typeof record.color === 'string' ? record.color : '#38bdf8',
    refractiveIndex: readFiniteNumber(record.refractiveIndex, 1),
    absorption: readFiniteNumber(record.absorption, 0),
    scattering: readFiniteNumber(record.scattering, 0),
    wall: readBoolean(record.wall, false),
  }
}

function parseMaterials(value: unknown): Material[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error('Invalid materials')
  }
  const materialsList = value.map((item, index) => parseMaterial(item, index))
  const ids = new Set<number>()
  for (const material of materialsList) {
    if (ids.has(material.id)) {
      throw new Error('Duplicate material id')
    }
    ids.add(material.id)
  }
  return materialsList
}

function parseShape(value: unknown, index: number): Shape {
  const record = requireRecord(value, `shapes[${index}]`)
  const id = readString(record.id, `shapes[${index}].id`)
  const materialId = readNumber(record.materialId, `shapes[${index}].materialId`)

  if (record.kind === 'polygon') {
    const points = readVec2List(record.points, `shapes[${index}].points`)
    if (points.length < 3) {
      throw new Error(`Invalid shapes[${index}].points`)
    }
    return { id, kind: 'polygon', closed: true, materialId, points }
  }

  if (record.kind === 'circle') {
    const center = readVec2(record.center, `shapes[${index}].center`)
    const radius = readNumber(record.radius, `shapes[${index}].radius`)
    if (radius <= 0) {
      throw new Error(`Invalid shapes[${index}].radius`)
    }
    if (record.radiusY === undefined || record.radiusY === null) {
      return { id, kind: 'circle', materialId, center, radius }
    }
    const radiusY = readNumber(record.radiusY, `shapes[${index}].radiusY`)
    if (radiusY <= 0) {
      throw new Error(`Invalid shapes[${index}].radiusY`)
    }
    return { id, kind: 'circle', materialId, center, radius, radiusY }
  }

  if (record.kind === 'tube') {
    const nodes = readVec2List(record.nodes, `shapes[${index}].nodes`)
    const handles = readVec2List(record.handles, `shapes[${index}].handles`)
    const width = readNumber(record.width, `shapes[${index}].width`)
    if (
      nodes.length < 2 ||
      handles.length !== (nodes.length - 1) * 2 ||
      width <= 0
    ) {
      throw new Error(`Invalid shapes[${index}]`)
    }
    let cap: 'flat' | 'round' | undefined
    if (record.cap !== undefined && record.cap !== null) {
      if (record.cap !== 'flat' && record.cap !== 'round') {
        throw new Error(`Invalid shapes[${index}].cap`)
      }
      cap = record.cap
    }
    return cap
      ? { id, kind: 'tube', materialId, width, cap, nodes, handles }
      : { id, kind: 'tube', materialId, width, nodes, handles }
  }

  if (record.kind === 'concaveLens') {
    const center = readVec2(record.center, `shapes[${index}].center`)
    const height = readNumber(record.height, `shapes[${index}].height`)
    const thickness = readNumber(record.thickness, `shapes[${index}].thickness`)
    let curvature: number
    if (record.curvature !== undefined && record.curvature !== null) {
      curvature = readNumber(record.curvature, `shapes[${index}].curvature`)
    } else if (record.width !== undefined && record.width !== null) {
      // Legacy files from before signed curvature stored the edge thickness as `width`.
      const width = readNumber(record.width, `shapes[${index}].width`)
      curvature = (width - thickness) / 2
    } else {
      throw new Error(`Invalid shapes[${index}].curvature`)
    }
    if (
      height <= 0 ||
      thickness <= 0 ||
      thickness + 2 * curvature <= 1e-4
    ) {
      throw new Error(`Invalid shapes[${index}]`)
    }
    return {
      id,
      kind: 'concaveLens',
      materialId,
      center,
      height,
      thickness,
      curvature,
    }
  }

  throw new Error(`Invalid shapes[${index}].kind`)
}

function parseSource(value: unknown, index: number): Source {
  const record = requireRecord(value, `sources[${index}]`)
  if (record.type !== 'point' && record.type !== 'plane') {
    throw new Error(`Invalid sources[${index}].type`)
  }
  const id = readString(record.id, `sources[${index}].id`)
  const position = readVec2(record.position, `sources[${index}].position`)
  const sigma = readNumber(record.sigma, `sources[${index}].sigma`)
  const amplitude = readNumber(record.amplitude, `sources[${index}].amplitude`)
  const phase = readNumber(record.phase, `sources[${index}].phase`)
  const wavelengthNm = readNumber(
    record.wavelengthNm,
    `sources[${index}].wavelengthNm`,
  )
  if (record.direction === undefined || record.direction === null) {
    return { id, type: record.type, position, sigma, amplitude, phase, wavelengthNm }
  }
  const direction = readVec2(record.direction, `sources[${index}].direction`)
  return {
    id,
    type: record.type,
    position,
    direction,
    sigma,
    amplitude,
    phase,
    wavelengthNm,
  }
}

function parseSensor(value: unknown, index: number): Sensor {
  const record = requireRecord(value, `sensors[${index}]`)
  if (record.kind !== 'point' && record.kind !== 'line') {
    throw new Error(`Invalid sensors[${index}].kind`)
  }
  const id = readString(record.id, `sensors[${index}].id`)
  const name =
    typeof record.name === 'string' && record.name.length > 0
      ? record.name
      : String.fromCharCode(65 + (index % 26))
  const enabled = readBoolean(record.enabled, true)
  if (record.kind === 'point') {
    return {
      id,
      kind: 'point',
      name,
      enabled,
      position: readVec2(record.position, `sensors[${index}].position`),
    }
  }
  return {
    id,
    kind: 'line',
    name,
    enabled,
    from: readVec2(record.from, `sensors[${index}].from`),
    to: readVec2(record.to, `sensors[${index}].to`),
  }
}

function parseProject(text: string): ProjectFile {
  let raw: unknown
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('Invalid JSON')
  }
  const root = requireRecord(raw, 'project')
  if (root.format !== PROJECT_FORMAT) {
    throw new Error('Unsupported project format')
  }
  if (
    root.version !== undefined &&
    (typeof root.version !== 'number' || root.version > PROJECT_VERSION)
  ) {
    throw new Error('Unsupported project version')
  }
  if (!Array.isArray(root.shapes) || !Array.isArray(root.sources) || !Array.isArray(root.sensors)) {
    throw new Error('Invalid project scene')
  }
  const resolutionValue = RESOLUTION_ORDER.includes(root.resolution as ResolutionPreset)
    ? (root.resolution as ResolutionPreset)
    : null
  if (!resolutionValue) {
    throw new Error('Invalid resolution')
  }
  return {
    format: PROJECT_FORMAT,
    version: PROJECT_VERSION,
    resolution: resolutionValue,
    simParams: parseSimParams(root.simParams),
    viewParams: parseViewParams(root.viewParams),
    materials: parseMaterials(root.materials),
    shapes: root.shapes.map((item, index) => parseShape(item, index)),
    sources: root.sources.map((item, index) => parseSource(item, index)),
    sensors: root.sensors.map((item, index) => parseSensor(item, index)),
  }
}

function resetHistoryToScene(): void {
  history.reset(createSceneSnapshot())
  historyVersion.value += 1
}

function nextIdCounterFromScene(): number {
  let max = 0
  const consider = (id: string) => {
    const match = /-(\d+)$/.exec(id)
    if (match) {
      const value = Number(match[1])
      if (Number.isFinite(value)) {
        max = Math.max(max, value)
      }
    }
  }
  for (const shape of shapes) {
    consider(shape.id)
  }
  for (const source of sources) {
    consider(source.id)
  }
  for (const sensor of sensors) {
    consider(sensor.id)
  }
  return max + 1
}

function applyProject(project: ProjectFile): void {
  shapes.splice(0, shapes.length, ...project.shapes.map(cloneShape))
  sources.splice(0, sources.length, ...project.sources.map(cloneSource))
  sensors.splice(0, sensors.length, ...project.sensors.map(cloneSensor))
  materials.splice(0, materials.length, ...project.materials.map(cloneMaterial))
  resolution.value = project.resolution
  Object.assign(simParams, project.simParams)
  Object.assign(viewParams, project.viewParams, {
    center: { ...project.viewParams.center },
  })
  selection.value = null
  activeTool.value = 'select'
  idCounter = nextIdCounterFromScene()
  resetHistoryToScene()
  probeReadback.value = null
  engineRef.value?.reset()
  markProjectSaved()
}

export function newProject(): void {
  shapes.splice(0, shapes.length)
  sources.splice(0, sources.length)
  sensors.splice(0, sensors.length)
  materials.splice(0, materials.length, ...defaultMaterials())
  Object.assign(simParams, defaultSimParams())
  const defaults = defaultViewParams()
  Object.assign(viewParams, { ...defaults, center: { ...defaults.center } })
  resolution.value = '1080p'
  selection.value = null
  activeTool.value = 'select'
  idCounter = 1
  resetHistoryToScene()
  probeReadback.value = null
  engineRef.value?.reset()
  markProjectSaved()
}

export function loadProject(text: string): void {
  applyProject(parseProject(text))
}

export function shapeCenter(shape: Shape): Vec2 {
  if (shape.kind === 'circle' || shape.kind === 'concaveLens') {
    return { ...shape.center }
  }
  if (shape.kind === 'polygon') {
    if (shape.points.length === 0) {
      return { x: 0, y: 0 }
    }
    let x = 0
    let y = 0
    for (const point of shape.points) {
      x += point.x
      y += point.y
    }
    return { x: x / shape.points.length, y: y / shape.points.length }
  }
  if (shape.nodes.length === 0) {
    return { x: 0, y: 0 }
  }
  let x = 0
  let y = 0
  for (const node of shape.nodes) {
    x += node.x
    y += node.y
  }
  return { x: x / shape.nodes.length, y: y / shape.nodes.length }
}

export function translateShape(shape: Shape, dx: number, dy: number): void {
  if (shape.kind === 'polygon') {
    for (const point of shape.points) {
      point.x += dx
      point.y += dy
    }
    return
  }
  if (shape.kind === 'circle' || shape.kind === 'concaveLens') {
    shape.center.x += dx
    shape.center.y += dy
    return
  }
  for (const node of shape.nodes) {
    node.x += dx
    node.y += dy
  }
  for (const handle of shape.handles) {
    handle.x += dx
    handle.y += dy
  }
}

export function materialUsageCount(materialId: number): number {
  return shapes.filter((shape) => shape.materialId === materialId).length
}

export function addMaterial(): Material | null {
  const used = new Set(materials.map((material) => material.id))
  let id = 1
  while (id < 255 && used.has(id)) {
    id += 1
  }
  if (used.has(id)) {
    return null
  }
  materials.push({
    id,
    name: `Material ${id}`,
    color: '#38bdf8',
    refractiveIndex: 1.4,
    absorption: 0.1,
    scattering: 0,
    wall: false,
  })
  return materials[materials.length - 1]
}

function selectSource(source: Source): Source {
  selection.value = { kind: 'source', id: source.id }
  activeTool.value = 'select'
  return source
}

function sourceLimitReached(): boolean {
  if (sources.length < MAX_SOURCES) {
    return false
  }
  if (sources.length > 0) {
    const last = sources[sources.length - 1]
    selection.value = { kind: 'source', id: last.id }
    activeTool.value = 'select'
  }
  return true
}

export function addSourceAt(position: Vec2): Source {
  if (sourceLimitReached()) {
    return sources[sources.length - 1]
  }
  sources.push({
    id: nextId('source'),
    type: 'point',
    position: {
      x: clamp(position.x, 0, DOMAIN_WIDTH_UM),
      y: clamp(position.y, 0, DOMAIN_HEIGHT_UM),
    },
    sigma: 0.3,
    amplitude: 1,
    phase: 0,
    wavelengthNm: 540,
  })
  const created = selectSource(sources[sources.length - 1])
  recordAction('actionAddSource')
  return created
}

export function addPlaneSourceAt(position: Vec2): Source {
  if (sourceLimitReached()) {
    return sources[sources.length - 1]
  }
  sources.push({
    id: nextId('plane-source'),
    type: 'plane',
    position: {
      x: clamp(position.x, 0, DOMAIN_WIDTH_UM),
      y: clamp(position.y, 0, DOMAIN_HEIGHT_UM),
    },
    direction: { x: 1, y: 0 },
    sigma: 0.45,
    amplitude: 1,
    phase: 0,
    wavelengthNm: 540,
  })
  const created = selectSource(sources[sources.length - 1])
  recordAction('actionAddPlaneSource')
  return created
}

export function addBarrierAt(position: Vec2): Shape {
  const x = clamp(position.x, 0.25, DOMAIN_WIDTH_UM - 0.25)
  const halfWidth = 0.2
  const y0 = clamp(position.y - 2, 0, DOMAIN_HEIGHT_UM)
  const y1 = clamp(position.y + 2, 0, DOMAIN_HEIGHT_UM)
  const shape: PolygonShape = {
    id: nextId('barrier'),
    kind: 'polygon',
    closed: true,
    materialId: materialIdByName('Wall', 1),
    points: [
      { x: x - halfWidth, y: y0 },
      { x: x + halfWidth, y: y0 },
      { x: x + halfWidth, y: y1 },
      { x: x - halfWidth, y: y1 },
    ],
  }
  shapes.push(shape)
  const created = shapes[shapes.length - 1]
  selection.value = { kind: 'shape', id: created.id }
  activeTool.value = 'select'
  recordAction('actionAddBarrier')
  return created
}

export function addLensAt(position: Vec2): Shape {
  const shape: CircleShape = {
    id: nextId('lens'),
    kind: 'circle',
    materialId: materialIdByName('Glass', 2),
    center: {
      x: clamp(position.x, 0, DOMAIN_WIDTH_UM),
      y: clamp(position.y, 0, DOMAIN_HEIGHT_UM),
    },
    radius: 1.6,
    radiusY: 1.1,
  }
  shapes.push(shape)
  const created = shapes[shapes.length - 1]
  selection.value = { kind: 'shape', id: created.id }
  activeTool.value = 'select'
  recordAction('actionAddLens')
  return created
}

export function addConcaveLensAt(position: Vec2): Shape {
  const shape: ConcaveLensShape = {
    id: nextId('concave-lens'),
    kind: 'concaveLens',
    materialId: materialIdByName('Glass', 2),
    center: {
      x: clamp(position.x, 0, DOMAIN_WIDTH_UM),
      y: clamp(position.y, 0, DOMAIN_HEIGHT_UM),
    },
    height: 3.2,
    thickness: 0.65,
    curvature: 1.275,
  }
  shapes.push(shape)
  const created = shapes[shapes.length - 1]
  selection.value = { kind: 'shape', id: created.id }
  activeTool.value = 'select'
  recordAction('actionAddConcaveLens')
  return created
}

export function addCircleAt(position: Vec2): Shape {
  const shape: CircleShape = {
    id: nextId('circle'),
    kind: 'circle',
    materialId: materialIdByName('Glass', 2),
    center: {
      x: clamp(position.x, 0, DOMAIN_WIDTH_UM),
      y: clamp(position.y, 0, DOMAIN_HEIGHT_UM),
    },
    radius: 1.2,
  }
  shapes.push(shape)
  const created = shapes[shapes.length - 1]
  selection.value = { kind: 'shape', id: created.id }
  activeTool.value = 'select'
  recordAction('actionAddCircle')
  return created
}

function regularPolygon(center: Vec2, radius: number, sides: number): Vec2[] {
  return Array.from({ length: sides }, (_, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / sides
    return {
      x: center.x + Math.cos(angle) * radius,
      y: center.y + Math.sin(angle) * radius,
    }
  })
}

export function addTriangleAt(position: Vec2): Shape {
  const center = {
    x: clamp(position.x, 0, DOMAIN_WIDTH_UM),
    y: clamp(position.y, 0, DOMAIN_HEIGHT_UM),
  }
  const shape: PolygonShape = {
    id: nextId('triangle'),
    kind: 'polygon',
    closed: true,
    materialId: materialIdByName('Glass', 2),
    points: regularPolygon(center, 1.5, 3),
  }
  shapes.push(shape)
  const created = shapes[shapes.length - 1]
  selection.value = { kind: 'shape', id: created.id }
  activeTool.value = 'select'
  recordAction('actionAddTriangle')
  return created
}

export function addPolygonAt(position: Vec2): Shape {
  const center = {
    x: clamp(position.x, 0, DOMAIN_WIDTH_UM),
    y: clamp(position.y, 0, DOMAIN_HEIGHT_UM),
  }
  const shape: PolygonShape = {
    id: nextId('polygon'),
    kind: 'polygon',
    closed: true,
    materialId: materialIdByName('Glass', 2),
    points: regularPolygon(center, 1.4, 6),
  }
  shapes.push(shape)
  const created = shapes[shapes.length - 1]
  selection.value = { kind: 'shape', id: created.id }
  activeTool.value = 'select'
  recordAction('actionAddPolygon')
  return created
}

export function addTubeAt(position: Vec2): Shape {
  const x = clamp(position.x, 2.4, DOMAIN_WIDTH_UM - 2.4)
  const y = clamp(position.y, 1.2, DOMAIN_HEIGHT_UM - 1.2)
  const shape: TubeShape = {
    id: nextId('tube'),
    kind: 'tube',
    materialId: materialIdByName('Guide', 4),
    width: 0.65,
    cap: 'round',
    nodes: [
      { x: x - 2.2, y: y + 0.9 },
      { x, y: y - 0.5 },
      { x: x + 2.2, y: y + 0.7 },
    ],
    handles: [
      { x: x - 1.4, y: y + 0.9 },
      { x: x - 0.7, y: y - 0.5 },
      { x: x + 0.7, y: y - 0.5 },
      { x: x + 1.4, y: y + 0.7 },
    ],
  }
  shapes.push(shape)
  const created = shapes[shapes.length - 1]
  selection.value = { kind: 'shape', id: created.id }
  activeTool.value = 'select'
  recordAction('actionAddTube')
  return created
}

function lerpPoint(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}

export function cubicPoint(
  p0: Vec2,
  p1: Vec2,
  p2: Vec2,
  p3: Vec2,
  t: number,
): Vec2 {
  const mt = 1 - t
  const a = mt * mt * mt
  const b = 3 * mt * mt * t
  const c = 3 * mt * t * t
  const d = t * t * t
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  }
}

function splitTubeSegment(shape: TubeShape, segment: number, rawT: number): number {
  const segmentCount = shape.nodes.length - 1
  if (segment < 0 || segment >= segmentCount) {
    return -1
  }
  const p0 = shape.nodes[segment]
  const p1 = shape.handles[segment * 2]
  const p2 = shape.handles[segment * 2 + 1]
  const p3 = shape.nodes[segment + 1]
  if (!p0 || !p1 || !p2 || !p3) {
    return -1
  }
  const t = clamp(rawT, 0.03, 0.97)
  const q0 = lerpPoint(p0, p1, t)
  const q1 = lerpPoint(p1, p2, t)
  const q2 = lerpPoint(p2, p3, t)
  const r0 = lerpPoint(q0, q1, t)
  const r1 = lerpPoint(q1, q2, t)
  const split = lerpPoint(r0, r1, t)

  // Keep the tangent direction but equalize the two handle lengths so the new
  // node is smooth and symmetric.
  const tangentX = r1.x - r0.x
  const tangentY = r1.y - r0.y
  const tangentLength = Math.hypot(tangentX, tangentY)
  let left = r0
  let right = r1
  if (tangentLength > 1e-9) {
    const nx = tangentX / tangentLength
    const ny = tangentY / tangentLength
    const half =
      (Math.hypot(r0.x - split.x, r0.y - split.y) +
        Math.hypot(r1.x - split.x, r1.y - split.y)) /
      2
    left = { x: split.x - nx * half, y: split.y - ny * half }
    right = { x: split.x + nx * half, y: split.y + ny * half }
  }

  shape.nodes.splice(segment + 1, 0, split)
  shape.handles.splice(segment * 2, 2, q0, left, right, q2)
  return segment + 1
}

export function insertTubeNodeAt(shape: TubeShape, segment: number, t: number): number {
  return splitTubeSegment(shape, segment, t)
}

export function insertTubeNode(shape: TubeShape, point: Vec2): number {
  const segmentCount = shape.nodes.length - 1
  if (segmentCount < 1) {
    return -1
  }

  let bestSegment = 0
  let bestT = 0.5
  let bestDistance = Number.POSITIVE_INFINITY

  for (let segment = 0; segment < segmentCount; segment++) {
    const p0 = shape.nodes[segment]
    const p1 = shape.handles[segment * 2]
    const p2 = shape.handles[segment * 2 + 1]
    const p3 = shape.nodes[segment + 1]
    if (!p0 || !p1 || !p2 || !p3) {
      continue
    }
    const samples = 64
    for (let index = 0; index <= samples; index++) {
      const t = index / samples
      const p = cubicPoint(p0, p1, p2, p3, t)
      const distance = (p.x - point.x) ** 2 + (p.y - point.y) ** 2
      if (distance < bestDistance) {
        bestDistance = distance
        bestSegment = segment
        bestT = t
      }
    }
  }

  // Refine the sample with a short local search.
  const p0 = shape.nodes[bestSegment]
  const p1 = shape.handles[bestSegment * 2]
  const p2 = shape.handles[bestSegment * 2 + 1]
  const p3 = shape.nodes[bestSegment + 1]
  if (!p0 || !p1 || !p2 || !p3) {
    return -1
  }
  let t = bestT
  let step = 1 / 64
  for (let iteration = 0; iteration < 16; iteration++) {
    step *= 0.5
    for (const candidate of [t - step, t + step]) {
      const tc = clamp(candidate, 0.03, 0.97)
      const p = cubicPoint(p0, p1, p2, p3, tc)
      const distance = (p.x - point.x) ** 2 + (p.y - point.y) ** 2
      if (distance < bestDistance) {
        bestDistance = distance
        t = tc
      }
    }
  }
  return splitTubeSegment(shape, bestSegment, t)
}

function insertPolygonPointOnSegment(
  shape: PolygonShape,
  segment: number,
  t: number,
): number {
  const count = shape.points.length
  if (count < 3 || segment < 0 || segment >= count) {
    return -1
  }
  const a = shape.points[segment]
  const b = shape.points[(segment + 1) % count]
  if (!a || !b) {
    return -1
  }
  const clampedT = clamp(t, 0.03, 0.97)
  shape.points.splice(segment + 1, 0, {
    x: a.x + (b.x - a.x) * clampedT,
    y: a.y + (b.y - a.y) * clampedT,
  })
  return segment + 1
}

export function insertPolygonPointAt(
  shape: PolygonShape,
  segment: number,
  point?: Vec2,
): number {
  const count = shape.points.length
  if (count < 3 || segment < 0 || segment >= count) {
    return -1
  }
  const a = shape.points[segment]
  const b = shape.points[(segment + 1) % count]
  if (!a || !b) {
    return -1
  }
  if (!point) {
    return insertPolygonPointOnSegment(shape, segment, 0.5)
  }
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSq = dx * dx + dy * dy
  const t =
    lengthSq > 1e-12
      ? ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq
      : 0.5
  return insertPolygonPointOnSegment(shape, segment, t)
}

export function insertPolygonPoint(shape: PolygonShape, point: Vec2): number {
  const count = shape.points.length
  if (count < 3) {
    return -1
  }
  let bestSegment = -1
  let bestT = 0.5
  let bestDistance = Number.POSITIVE_INFINITY
  for (let segment = 0; segment < count; segment++) {
    const a = shape.points[segment]
    const b = shape.points[(segment + 1) % count]
    if (!a || !b) {
      continue
    }
    const dx = b.x - a.x
    const dy = b.y - a.y
    const lengthSq = dx * dx + dy * dy
    const rawT =
      lengthSq > 1e-12
        ? ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq
        : 0.5
    const t = clamp(rawT, 0, 1)
    const px = a.x + dx * t
    const py = a.y + dy * t
    const distance = (px - point.x) ** 2 + (py - point.y) ** 2
    if (distance < bestDistance) {
      bestDistance = distance
      bestSegment = segment
      bestT = t
    }
  }
  if (bestSegment < 0) {
    return -1
  }
  return insertPolygonPointOnSegment(shape, bestSegment, bestT)
}

export function removePolygonPoint(shape: PolygonShape, index: number): boolean {
  if (shape.points.length <= 3 || index < 0 || index >= shape.points.length) {
    return false
  }
  shape.points.splice(index, 1)
  return true
}

export function removeShape(id: string): void {
  const index = shapes.findIndex((shape) => shape.id === id)
  if (index < 0) {
    return
  }
  shapes.splice(index, 1)
  if (selection.value?.kind === 'shape' && selection.value.id === id) {
    selection.value = null
  }
  recordAction('actionDeleteShape')
}

export function removeSource(id: string): void {
  const index = sources.findIndex((source) => source.id === id)
  if (index < 0) {
    return
  }
  sources.splice(index, 1)
  if (selection.value?.kind === 'source' && selection.value.id === id) {
    selection.value = null
  }
  recordAction('actionDeleteSource')
}

export function enabledPointSensors(): PointSensor[] {
  return sensors.filter(
    (sensor): sensor is PointSensor => sensor.kind === 'point' && sensor.enabled,
  )
}

export function enabledLineSensors(): LineSensor[] {
  return sensors.filter(
    (sensor): sensor is LineSensor => sensor.kind === 'line' && sensor.enabled,
  )
}

/** Builds the engine probe set; order matches `enabledPointSensors`/`enabledLineSensors`. */
export function probeSetFromSensors(): ProbeSet {
  const points: ProbePoint[] = enabledPointSensors().map((sensor) => ({
    id: sensor.id,
    position: { ...sensor.position },
  }))
  const lines = enabledLineSensors().map((sensor) => ({
    id: sensor.id,
    from: { ...sensor.from },
    to: { ...sensor.to },
  }))
  return { points, lines }
}

function nextSensorName(): string {
  const used = new Set(sensors.map((sensor) => sensor.name))
  for (let index = 0; index < 26; index++) {
    const name = String.fromCharCode(65 + index)
    if (!used.has(name)) {
      return name
    }
  }
  return `S${sensors.length + 1}`
}

function selectSensor(sensor: Sensor): Sensor {
  selection.value = { kind: 'sensor', id: sensor.id }
  activeTool.value = 'select'
  return sensor
}

function sensorPointCount(): number {
  return sensors.filter((sensor) => sensor.kind === 'point').length
}

function sensorLineCount(): number {
  return sensors.filter((sensor) => sensor.kind === 'line').length
}

export function addPointSensorAt(position: Vec2): PointSensor | null {
  if (sensorPointCount() >= PROBE_POINT_COUNT) {
    return null
  }
  const sensor: PointSensor = {
    id: nextId('sensor-point'),
    kind: 'point',
    name: nextSensorName(),
    enabled: true,
    position: {
      x: clamp(position.x, 0, DOMAIN_WIDTH_UM),
      y: clamp(position.y, 0, DOMAIN_HEIGHT_UM),
    },
  }
  sensors.push(sensor)
  const created = selectSensor(sensors[sensors.length - 1]) as PointSensor
  recordAction('actionAddPointSensor')
  return created
}

export function addLineSensor(from: Vec2, to: Vec2): LineSensor | null {
  if (sensorLineCount() >= MAX_PROBE_LINES) {
    return null
  }
  let startX = clamp(from.x, 0, DOMAIN_WIDTH_UM)
  let startY = clamp(from.y, 0, DOMAIN_HEIGHT_UM)
  let endX = clamp(to.x, 0, DOMAIN_WIDTH_UM)
  let endY = clamp(to.y, 0, DOMAIN_HEIGHT_UM)
  if (Math.hypot(endX - startX, endY - startY) < 0.2) {
    // Keep a degenerate click usable: default to a short vertical strip.
    endX = startX
    endY = clamp(startY + 1, 0, DOMAIN_HEIGHT_UM)
    if (endY - startY < 0.2) {
      startY = clamp(endY - 1, 0, DOMAIN_HEIGHT_UM)
    }
  }
  const sensor: LineSensor = {
    id: nextId('sensor-line'),
    kind: 'line',
    name: nextSensorName(),
    enabled: true,
    from: { x: startX, y: startY },
    to: { x: endX, y: endY },
  }
  sensors.push(sensor)
  const created = selectSensor(sensors[sensors.length - 1]) as LineSensor
  recordAction('actionAddLineSensor')
  return created
}

export function removeSensor(id: string): void {
  const index = sensors.findIndex((sensor) => sensor.id === id)
  if (index < 0) {
    return
  }
  sensors.splice(index, 1)
  if (selection.value?.kind === 'sensor' && selection.value.id === id) {
    selection.value = null
  }
  recordAction('actionDeleteSensor')
}

export function removeSelection(): void {
  const current = selection.value
  if (!current) {
    return
  }
  if (current.kind === 'shape') {
    removeShape(current.id)
  } else if (current.kind === 'source') {
    removeSource(current.id)
  } else {
    removeSensor(current.id)
  }
  selection.value = null
}

export function addSlitAt(position: Vec2): Shape[] {
  const x = clamp(position.x, 0.3, DOMAIN_WIDTH_UM - 0.3)
  const gap = 0.65
  const halfWidth = 0.2
  const materialId = materialIdByName('Wall', 1)
  const topEnd = clamp(position.y - gap, 0.2, DOMAIN_HEIGHT_UM - 0.2)
  const bottomStart = clamp(position.y + gap, 0.2, DOMAIN_HEIGHT_UM - 0.2)
  const created: Shape[] = []

  if (topEnd > 0.25) {
    const top: PolygonShape = {
      id: nextId('slit-top'),
      kind: 'polygon',
      closed: true,
      materialId,
      points: [
        { x: x - halfWidth, y: 0 },
        { x: x + halfWidth, y: 0 },
        { x: x + halfWidth, y: topEnd },
        { x: x - halfWidth, y: topEnd },
      ],
    }
    shapes.push(top)
    created.push(shapes[shapes.length - 1])
  }
  if (bottomStart < DOMAIN_HEIGHT_UM - 0.25) {
    const bottom: PolygonShape = {
      id: nextId('slit-bottom'),
      kind: 'polygon',
      closed: true,
      materialId,
      points: [
        { x: x - halfWidth, y: bottomStart },
        { x: x + halfWidth, y: bottomStart },
        { x: x + halfWidth, y: DOMAIN_HEIGHT_UM },
        { x: x - halfWidth, y: DOMAIN_HEIGHT_UM },
      ],
    }
    shapes.push(bottom)
    created.push(shapes[shapes.length - 1])
  }

  if (created.length > 0) {
    selection.value = { kind: 'shape', id: created[0].id }
    recordAction('actionAddSlit')
  }
  activeTool.value = 'select'
  return created
}

export function setZoom(nextZoom: number): void {
  const zoom = clamp(nextZoom, 1, MAX_ZOOM)
  viewParams.zoom = zoom
  const center = clampViewCenter(zoom, viewParams.center)
  viewParams.center.x = center.x
  viewParams.center.y = center.y
}

export function setZoomAt(nextZoom: number, anchor: Vec2, screen: Vec2): void {
  const zoom = clamp(nextZoom, 1, MAX_ZOOM)
  const width = DOMAIN_WIDTH_UM / zoom
  const height = DOMAIN_HEIGHT_UM / zoom
  const center = clampViewCenter(zoom, {
    x: anchor.x - (screen.x - 0.5) * width,
    y: anchor.y - (screen.y - 0.5) * height,
  })
  viewParams.zoom = zoom
  viewParams.center.x = center.x
  viewParams.center.y = center.y
}

export function panTo(center: Vec2): void {
  const clamped = clampViewCenter(viewParams.zoom, center)
  viewParams.center.x = clamped.x
  viewParams.center.y = clamped.y
}

export function resetView(): void {
  viewParams.zoom = 1
  viewParams.center.x = DOMAIN_WIDTH_UM / 2
  viewParams.center.y = DOMAIN_HEIGHT_UM / 2
}

export function attachEngine(engine: WaveEngine): void {
  engineRef.value = engine
}

export function detachEngine(engine: WaveEngine | null): void {
  if (engine && engineRef.value === engine) {
    engineRef.value = null
  }
}

export function resetSimulation(): void {
  engineRef.value?.reset()
}

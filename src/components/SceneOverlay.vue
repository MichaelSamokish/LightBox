<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n, type MessageKey } from '../i18n'
import {
  DOMAIN_HEIGHT_UM,
  DOMAIN_WIDTH_UM,
  resolveViewRect,
} from '../engine/config'
import { concaveLensOutline } from '../engine/geometry'
import type {
  CircleShape,
  ConcaveLensShape,
  LineSensor,
  PointSensor,
  PolygonShape,
  Sensor,
  Source,
  TubeShape,
  Vec2,
} from '../engine/types'
import {
  activeTool,
  addBarrierAt,
  addCircleAt,
  addConcaveLensAt,
  addLensAt,
  addLineSensor,
  addPlaneSourceAt,
  addPointSensorAt,
  addPolygonAt,
  addSlitAt,
  addSourceAt,
  addTriangleAt,
  addTubeAt,
  cubicPoint,
  insertPolygonPoint,
  insertPolygonPointAt,
  insertTubeNode,
  insertTubeNodeAt,
  materials,
  panTo,
  recordAction,
  removePolygonPoint,
  removeSelection,
  removeSensor,
  removeShape,
  removeSource,
  selection,
  sensors,
  setZoomAt,
  shapes,
  sources,
  viewParams,
} from '../simulation'

type EditableShape = PolygonShape | CircleShape | TubeShape | ConcaveLensShape

type Drag =
  | {
      kind: 'pan'
      startClient: Vec2
      startCenter: Vec2
      width: number
      height: number
    }
  | { kind: 'shape'; shape: EditableShape; origin: EditableShape; start: Vec2 }
  | { kind: 'vertex'; shape: PolygonShape; index: number; origin: Vec2; start: Vec2 }
  | { kind: 'circleRadius'; shape: CircleShape; axis: 'x' | 'y' }
  | { kind: 'tubeNode'; shape: TubeShape; index: number; origin: TubeShape; start: Vec2 }
  | { kind: 'tubeHandle'; shape: TubeShape; index: number; origin: Vec2; start: Vec2 }
  | { kind: 'source'; source: Source; origin: Vec2; start: Vec2 }
  | {
      kind: 'sensor'
      sensor: Sensor
      originPoint: Vec2
      originFrom: Vec2
      originTo: Vec2
      start: Vec2
    }
  | {
      kind: 'sensorEnd'
      sensor: LineSensor
      end: 'from' | 'to'
      origin: Vec2
      start: Vec2
    }

const svgRef = ref<SVGSVGElement | null>(null)
const panning = ref(false)
const spaceDown = ref(false)
const measureStart = ref<Vec2 | null>(null)
const measureEnd = ref<Vec2 | null>(null)
const sensorLineStart = ref<Vec2 | null>(null)
const sensorLineHover = ref<Vec2 | null>(null)

let drag: Drag | null = null
let dragChanged = false

const viewRect = computed(() => resolveViewRect(viewParams.zoom, viewParams.center))
const viewBox = computed(
  () => `${viewRect.value.x} ${viewRect.value.y} ${viewRect.value.width} ${viewRect.value.height}`,
)
const zoom = computed(() => viewParams.zoom)
const handleRadius = computed(() => 0.055 / zoom.value)
const vertexRadius = computed(() => 0.085 / zoom.value)
const sourceHitRadius = computed(() => 0.2 / zoom.value)
const sourceDotRadius = computed(() => 0.055 / zoom.value)
const sourceRingRadius = computed(() => 0.13 / zoom.value)
const insertRadius = computed(() => 0.09 / zoom.value)
const contourWidth = computed(() => 0.04 / zoom.value)
const sensorHitRadius = computed(() => 0.22 / zoom.value)
const sensorRingRadius = computed(() => 0.13 / zoom.value)
const sensorCrossRadius = computed(() => 0.22 / zoom.value)
const sensorDotRadius = computed(() => 0.045 / zoom.value)
const sensorHitWidth = computed(() => Math.max(0.28 / zoom.value, 0.18))
const sensorTick = computed(() => 0.16 / zoom.value)

const { t } = useI18n()

const materialById = computed(
  () => new Map(materials.map((material) => [material.id, material])),
)

const polygons = computed(() =>
  shapes.filter((shape): shape is PolygonShape => shape.kind === 'polygon'),
)
const circles = computed(() =>
  shapes.filter((shape): shape is CircleShape => shape.kind === 'circle'),
)
const tubes = computed(() =>
  shapes.filter((shape): shape is TubeShape => shape.kind === 'tube'),
)
const concaveLenses = computed(() =>
  shapes.filter((shape): shape is ConcaveLensShape => shape.kind === 'concaveLens'),
)

const selectedShape = computed<EditableShape | null>(() => {
  const current = selection.value
  if (current?.kind !== 'shape') {
    return null
  }
  return (shapes.find((shape) => shape.id === current.id) as
    | EditableShape
    | undefined) ?? null
})
const selectedPolygon = computed(() =>
  selectedShape.value?.kind === 'polygon' ? selectedShape.value : null,
)
const selectedCircle = computed(() =>
  selectedShape.value?.kind === 'circle' ? selectedShape.value : null,
)
const selectedTube = computed(() =>
  selectedShape.value?.kind === 'tube' ? selectedShape.value : null,
)
const tubeInsertPoints = computed(() => {
  const tube = selectedTube.value
  if (!tube) {
    return []
  }
  return Array.from(
    { length: Math.max(tube.nodes.length - 1, 0) },
    (_, segment) => tubeMidpoint(tube, segment),
  )
})
const polygonInsertPoints = computed(() => {
  const polygon = selectedPolygon.value
  if (!polygon) {
    return []
  }
  return Array.from({ length: polygon.points.length }, (_, segment) =>
    polygonMidpoint(polygon, segment),
  )
})
const handlesVisible = computed(() => activeTool.value === 'select')

const pointSensors = computed(() =>
  sensors.filter((sensor): sensor is PointSensor => sensor.kind === 'point'),
)
const lineSensors = computed(() =>
  sensors.filter((sensor): sensor is LineSensor => sensor.kind === 'line'),
)
const selectedLineSensor = computed<LineSensor | null>(() => {
  const current = selection.value
  if (current?.kind !== 'sensor') {
    return null
  }
  const sensor = sensors.find((item) => item.id === current.id)
  return sensor?.kind === 'line' ? sensor : null
})
const selectedPointSensor = computed<PointSensor | null>(() => {
  const current = selection.value
  if (current?.kind !== 'sensor') {
    return null
  }
  const sensor = sensors.find((item) => item.id === current.id)
  return sensor?.kind === 'point' ? sensor : null
})

interface LineDecor {
  sensor: LineSensor
  fromTick: { x1: number; y1: number; x2: number; y2: number }
  toTick: { x1: number; y1: number; x2: number; y2: number }
}

function lineTick(sensor: LineSensor, at: Vec2) {
  const dx = sensor.to.x - sensor.from.x
  const dy = sensor.to.y - sensor.from.y
  const length = Math.hypot(dx, dy) || 1
  const nx = -dy / length
  const ny = dx / length
  const size = sensorTick.value
  return {
    x1: at.x - nx * size,
    y1: at.y - ny * size,
    x2: at.x + nx * size,
    y2: at.y + ny * size,
  }
}

const lineSensorDecor = computed<LineDecor[]>(() =>
  lineSensors.value.map((sensor) => ({
    sensor,
    fromTick: lineTick(sensor, sensor.from),
    toTick: lineTick(sensor, sensor.to),
  })),
)

const measureDistance = computed(() => {
  if (!measureStart.value || !measureEnd.value) {
    return 0
  }
  return Math.hypot(
    measureEnd.value.x - measureStart.value.x,
    measureEnd.value.y - measureStart.value.y,
  )
})
const measureMidpoint = computed<Vec2>(() => {
  if (!measureStart.value || !measureEnd.value) {
    return { x: 0, y: 0 }
  }
  return {
    x: (measureStart.value.x + measureEnd.value.x) / 2,
    y: (measureStart.value.y + measureEnd.value.y) / 2,
  }
})

const cursorClass = computed(() => {
  if (panning.value) {
    return 'is-grabbing'
  }
  if (spaceDown.value || activeTool.value === 'pan') {
    return 'is-grab'
  }
  if (activeTool.value !== 'select') {
    return 'is-crosshair'
  }
  return ''
})

function isShapeSelected(id: string): boolean {
  return selection.value?.kind === 'shape' && selection.value.id === id
}

function isSourceSelected(id: string): boolean {
  return selection.value?.kind === 'source' && selection.value.id === id
}

function isSensorSelected(id: string): boolean {
  return selection.value?.kind === 'sensor' && selection.value.id === id
}

function colorOf(materialId: number): string {
  return materialById.value.get(materialId)?.color ?? '#ffffff'
}

function polygonPoints(shape: PolygonShape): string {
  return shape.points.map((point) => `${point.x},${point.y}`).join(' ')
}

function concaveLensPoints(shape: ConcaveLensShape): string {
  return concaveLensOutline(shape, 32)
    .map((point) => `${point.x},${point.y}`)
    .join(' ')
}

function polygonMidpoint(shape: PolygonShape, segment: number): Vec2 {
  const count = shape.points.length
  const a = shape.points[segment]
  const b = shape.points[(segment + 1) % count]
  if (!a || !b) {
    return { x: 0, y: 0 }
  }
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  }
}

function tubePath(shape: TubeShape): string {
  if (shape.nodes.length < 2) {
    return ''
  }
  let path = `M ${shape.nodes[0].x} ${shape.nodes[0].y}`
  for (let segment = 0; segment < shape.nodes.length - 1; segment++) {
    const first = shape.handles[segment * 2]
    const second = shape.handles[segment * 2 + 1]
    const end = shape.nodes[segment + 1]
    if (!first || !second) {
      break
    }
    path += ` C ${first.x} ${first.y}, ${second.x} ${second.y}, ${end.x} ${end.y}`
  }
  return path
}

function tubeMaskId(id: string): string {
  return `tube-mask-${id.replace(/[^a-zA-Z0-9_-]/g, '-')}`
}

function tubeLineCap(shape: TubeShape): 'round' | 'butt' {
  return shape.cap === 'flat' ? 'butt' : 'round'
}

function handleAnchor(shape: TubeShape, index: number): Vec2 {
  const nodeIndex = index % 2 === 0 ? index / 2 : (index + 1) / 2
  return shape.nodes[Math.min(nodeIndex, shape.nodes.length - 1)] ?? { x: 0, y: 0 }
}

function handleNodeIndex(handleIndex: number): number {
  return handleIndex % 2 === 0 ? handleIndex / 2 : (handleIndex + 1) / 2
}

function oppositeHandleIndex(shape: TubeShape, handleIndex: number): number {
  const segmentCount = shape.nodes.length - 1
  if (handleIndex % 2 === 0) {
    return handleIndex / 2 > 0 ? handleIndex - 1 : -1
  }
  return (handleIndex - 1) / 2 < segmentCount - 1 ? handleIndex + 1 : -1
}

function mirrorTubeHandle(shape: TubeShape, handleIndex: number): void {
  const opposite = oppositeHandleIndex(shape, handleIndex)
  const node = shape.nodes[handleNodeIndex(handleIndex)]
  const handle = shape.handles[handleIndex]
  const mirror = opposite >= 0 ? shape.handles[opposite] : undefined
  if (!node || !handle || !mirror) {
    return
  }
  mirror.x = node.x * 2 - handle.x
  mirror.y = node.y * 2 - handle.y
}

function tubeMidpoint(shape: TubeShape, segment: number): Vec2 {
  const p0 = shape.nodes[segment]
  const p1 = shape.handles[segment * 2]
  const p2 = shape.handles[segment * 2 + 1]
  const p3 = shape.nodes[segment + 1]
  if (!p0 || !p1 || !p2 || !p3) {
    return { x: 0, y: 0 }
  }
  return cubicPoint(p0, p1, p2, p3, 0.5)
}

function insertSegmentPoint(shape: TubeShape, segment: number, event: PointerEvent) {
  if (activeTool.value !== 'select') {
    return
  }
  event.preventDefault()
  event.stopPropagation()
  const inserted = insertTubeNodeAt(shape, segment, 0.5)
  if (inserted < 0) {
    return
  }
  selection.value = { kind: 'shape', id: shape.id }
  recordAction('actionInsertTubePoint')
}

function insertPolygonSegmentPoint(
  shape: PolygonShape,
  segment: number,
  event: PointerEvent,
) {
  if (activeTool.value !== 'select') {
    return
  }
  event.preventDefault()
  event.stopPropagation()
  const inserted = insertPolygonPointAt(shape, segment)
  if (inserted < 0) {
    return
  }
  selection.value = { kind: 'shape', id: shape.id }
  recordAction('actionInsertPolygonPoint')
}

function onPolygonDoubleClick(shape: PolygonShape, event: MouseEvent) {
  if (activeTool.value !== 'select') {
    return
  }
  const world = toWorld(event)
  if (!world) {
    return
  }
  const inserted = insertPolygonPoint(shape, world)
  if (inserted < 0) {
    return
  }
  selection.value = { kind: 'shape', id: shape.id }
  recordAction('actionInsertPolygonPoint')
  event.preventDefault()
  event.stopPropagation()
}

function deletePolygonVertex(
  shape: PolygonShape,
  index: number,
  event: Event,
) {
  event.preventDefault()
  event.stopPropagation()
  if (!removePolygonPoint(shape, index)) {
    return
  }
  selection.value = { kind: 'shape', id: shape.id }
  recordAction('actionRemovePolygonPoint')
}

function onTubeDoubleClick(shape: TubeShape, event: MouseEvent) {
  if (activeTool.value !== 'select') {
    return
  }
  const world = toWorld(event)
  if (!world) {
    return
  }
  const inserted = insertTubeNode(shape, world)
  if (inserted < 0) {
    return
  }
  selection.value = { kind: 'shape', id: shape.id }
  recordAction('actionInsertTubePoint')
  event.preventDefault()
  event.stopPropagation()
}

function sourceLine(source: Source): { x1: number; y1: number; x2: number; y2: number } {
  const direction = source.direction ?? { x: 1, y: 0 }
  const length = Math.hypot(direction.x, direction.y) || 1
  const nx = -direction.y / length
  const ny = direction.x / length
  const radius = 0.28 / zoom.value
  return {
    x1: source.position.x - nx * radius,
    y1: source.position.y - ny * radius,
    x2: source.position.x + nx * radius,
    y2: source.position.y + ny * radius,
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function clampToDomain(point: Vec2): Vec2 {
  return {
    x: clamp(point.x, 0, DOMAIN_WIDTH_UM),
    y: clamp(point.y, 0, DOMAIN_HEIGHT_UM),
  }
}

function toWorld(event: { clientX: number; clientY: number }): Vec2 | null {
  const svg = svgRef.value
  if (!svg) {
    return null
  }
  const matrix = svg.getScreenCTM()
  if (!matrix) {
    return null
  }
  const point = svg.createSVGPoint()
  point.x = event.clientX
  point.y = event.clientY
  const world = point.matrixTransform(matrix.inverse())
  return { x: world.x, y: world.y }
}

function eventScreen(event: { clientX: number; clientY: number }): Vec2 {
  const svg = svgRef.value
  if (!svg) {
    return { x: 0, y: 0 }
  }
  const rect = svg.getBoundingClientRect()
  return {
    x: rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0.5,
    y: rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5,
  }
}

function isPanGesture(event: PointerEvent): boolean {
  return event.button === 1 || event.altKey || spaceDown.value
}

function cloneShape(shape: EditableShape): EditableShape {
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

function attachDragListeners() {
  dragChanged = false
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerUp)
}

function detachDragListeners() {
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
  window.removeEventListener('pointercancel', onPointerUp)
}

function beginPan(event: PointerEvent) {
  const svg = svgRef.value
  if (!svg) {
    return
  }
  const rect = svg.getBoundingClientRect()
  drag = {
    kind: 'pan',
    startClient: { x: event.clientX, y: event.clientY },
    startCenter: { ...viewParams.center },
    width: Math.max(rect.width, 1),
    height: Math.max(rect.height, 1),
  }
  panning.value = true
  attachDragListeners()
  event.preventDefault()
}

function onPointerMove(event: PointerEvent) {
  if (!drag) {
    return
  }
  if (drag.kind === 'pan') {
    const viewWidth = DOMAIN_WIDTH_UM / viewParams.zoom
    const viewHeight = DOMAIN_HEIGHT_UM / viewParams.zoom
    const dx = ((event.clientX - drag.startClient.x) / drag.width) * viewWidth
    const dy = ((event.clientY - drag.startClient.y) / drag.height) * viewHeight
    panTo({
      x: drag.startCenter.x - dx,
      y: drag.startCenter.y - dy,
    })
    return
  }

  const world = toWorld(event)
  if (!world) {
    return
  }
  dragChanged = true

  switch (drag.kind) {
    case 'shape': {
      const dx = world.x - drag.start.x
      const dy = world.y - drag.start.y
      const shape = drag.shape
      const origin = drag.origin
      if (shape.kind === 'polygon' && origin.kind === 'polygon') {
        shape.points = origin.points.map((point) => ({
          x: point.x + dx,
          y: point.y + dy,
        }))
      } else if (shape.kind === 'circle' && origin.kind === 'circle') {
        shape.center.x = origin.center.x + dx
        shape.center.y = origin.center.y + dy
      } else if (shape.kind === 'tube' && origin.kind === 'tube') {
        shape.nodes = origin.nodes.map((point) => ({ x: point.x + dx, y: point.y + dy }))
        shape.handles = origin.handles.map((point) => ({ x: point.x + dx, y: point.y + dy }))
      } else if (shape.kind === 'concaveLens' && origin.kind === 'concaveLens') {
        shape.center.x = origin.center.x + dx
        shape.center.y = origin.center.y + dy
      }
      break
    }
    case 'vertex': {
      drag.shape.points[drag.index].x = drag.origin.x + (world.x - drag.start.x)
      drag.shape.points[drag.index].y = drag.origin.y + (world.y - drag.start.y)
      break
    }
    case 'circleRadius': {
      if (drag.axis === 'x') {
        drag.shape.radius = Math.max(Math.abs(world.x - drag.shape.center.x), 0.05)
      } else {
        drag.shape.radiusY = Math.max(Math.abs(world.y - drag.shape.center.y), 0.05)
      }
      break
    }
    case 'tubeNode': {
      const origin = drag.origin
      const nodeIndex = drag.index
      const dx = world.x - drag.start.x
      const dy = world.y - drag.start.y
      const node = drag.shape.nodes[nodeIndex]
      const originNode = origin.nodes[nodeIndex]
      if (!node || !originNode) {
        break
      }
      node.x = originNode.x + dx
      node.y = originNode.y + dy
      const incoming = nodeIndex > 0 ? nodeIndex * 2 - 1 : -1
      const outgoing = nodeIndex < origin.nodes.length - 1 ? nodeIndex * 2 : -1
      if (incoming >= 0) {
        const handle = drag.shape.handles[incoming]
        const originHandle = origin.handles[incoming]
        if (handle && originHandle) {
          handle.x = originHandle.x + dx
          handle.y = originHandle.y + dy
        }
      }
      if (outgoing >= 0) {
        const handle = drag.shape.handles[outgoing]
        const originHandle = origin.handles[outgoing]
        if (handle && originHandle) {
          handle.x = originHandle.x + dx
          handle.y = originHandle.y + dy
        }
      }
      break
    }
    case 'tubeHandle': {
      const handle = drag.shape.handles[drag.index]
      handle.x = drag.origin.x + (world.x - drag.start.x)
      handle.y = drag.origin.y + (world.y - drag.start.y)
      mirrorTubeHandle(drag.shape, drag.index)
      break
    }
    case 'source': {
      drag.source.position.x = drag.origin.x + (world.x - drag.start.x)
      drag.source.position.y = drag.origin.y + (world.y - drag.start.y)
      break
    }
    case 'sensor': {
      const dx = world.x - drag.start.x
      const dy = world.y - drag.start.y
      if (drag.sensor.kind === 'point') {
        drag.sensor.position.x = drag.originPoint.x + dx
        drag.sensor.position.y = drag.originPoint.y + dy
      } else {
        drag.sensor.from.x = drag.originFrom.x + dx
        drag.sensor.from.y = drag.originFrom.y + dy
        drag.sensor.to.x = drag.originTo.x + dx
        drag.sensor.to.y = drag.originTo.y + dy
      }
      break
    }
    case 'sensorEnd': {
      const target = drag.sensor[drag.end]
      target.x = drag.origin.x + (world.x - drag.start.x)
      target.y = drag.origin.y + (world.y - drag.start.y)
      break
    }
  }
}

function dragActionLabel(kind: Drag['kind']): MessageKey {
  switch (kind) {
    case 'shape':
      return 'actionMoveShape'
    case 'source':
      return 'actionMoveSource'
    case 'sensor':
    case 'sensorEnd':
      return 'actionMoveSensor'
    default:
      return 'actionEditShape'
  }
}

function onPointerUp() {
  const completed = drag
  const changed = dragChanged
  drag = null
  dragChanged = false
  panning.value = false
  detachDragListeners()
  if (completed && completed.kind !== 'pan' && changed) {
    recordAction(dragActionLabel(completed.kind))
  }
}

function placeAt(event: PointerEvent) {
  const world = toWorld(event)
  if (!world) {
    return
  }
  const point = clampToDomain(world)
  switch (activeTool.value) {
    case 'source':
      addSourceAt(point)
      return
    case 'planeSource':
      addPlaneSourceAt(point)
      return
    case 'sensorPoint':
      addPointSensorAt(point)
      return
    case 'sensorLine':
      if (!sensorLineStart.value) {
        sensorLineStart.value = point
        sensorLineHover.value = point
      } else {
        const start = sensorLineStart.value
        sensorLineStart.value = null
        sensorLineHover.value = null
        addLineSensor(start, point)
      }
      return
    case 'barrier':
      addBarrierAt(point)
      return
    case 'lens':
      addLensAt(point)
      return
    case 'concaveLens':
      addConcaveLensAt(point)
      return
    case 'circle':
      addCircleAt(point)
      return
    case 'triangle':
      addTriangleAt(point)
      return
    case 'polygon':
      addPolygonAt(point)
      return
    case 'tube':
      addTubeAt(point)
      return
    case 'slit':
      addSlitAt(point)
      return
    case 'measure':
      if (!measureStart.value || measureEnd.value) {
        measureStart.value = point
        measureEnd.value = null
      } else {
        measureEnd.value = point
      }
      return
    default:
      return
  }
}

function onCanvasPointerDown(event: PointerEvent) {
  if (isPanGesture(event) || activeTool.value === 'pan') {
    beginPan(event)
    return
  }
  if (event.button !== 0) {
    return
  }
  if (activeTool.value !== 'select') {
    placeAt(event)
    event.preventDefault()
    return
  }
  selection.value = null
  measureStart.value = null
  measureEnd.value = null
  sensorLineStart.value = null
  sensorLineHover.value = null
}

function onCanvasPointerMove(event: PointerEvent) {
  if (drag || activeTool.value !== 'sensorLine' || !sensorLineStart.value) {
    return
  }
  const world = toWorld(event)
  if (world) {
    sensorLineHover.value = clampToDomain(world)
  }
}

function onShapePointerDown(shape: EditableShape, event: PointerEvent) {
  if (isPanGesture(event) || activeTool.value === 'pan') {
    beginPan(event)
    event.stopPropagation()
    return
  }
  if (activeTool.value === 'erase') {
    removeShape(shape.id)
    event.preventDefault()
    event.stopPropagation()
    return
  }
  if (activeTool.value !== 'select') {
    placeAt(event)
    event.preventDefault()
    event.stopPropagation()
    return
  }
  if (event.button !== 0) {
    return
  }
  const world = toWorld(event)
  if (!world) {
    return
  }
  selection.value = { kind: 'shape', id: shape.id }
  drag = {
    kind: 'shape',
    shape,
    origin: cloneShape(shape),
    start: world,
  }
  attachDragListeners()
  event.preventDefault()
  event.stopPropagation()
}

function onSourcePointerDown(source: Source, event: PointerEvent) {
  if (isPanGesture(event) || activeTool.value === 'pan') {
    beginPan(event)
    event.stopPropagation()
    return
  }
  if (activeTool.value === 'erase') {
    removeSource(source.id)
    event.preventDefault()
    event.stopPropagation()
    return
  }
  if (activeTool.value !== 'select') {
    placeAt(event)
    event.preventDefault()
    event.stopPropagation()
    return
  }
  if (event.button !== 0) {
    return
  }
  const world = toWorld(event)
  if (!world) {
    return
  }
  selection.value = { kind: 'source', id: source.id }
  drag = {
    kind: 'source',
    source,
    origin: { ...source.position },
    start: world,
  }
  attachDragListeners()
  event.preventDefault()
  event.stopPropagation()
}

function onSensorPointerDown(sensor: Sensor, event: PointerEvent) {
  if (isPanGesture(event) || activeTool.value === 'pan') {
    beginPan(event)
    event.stopPropagation()
    return
  }
  if (activeTool.value === 'erase') {
    removeSensor(sensor.id)
    event.preventDefault()
    event.stopPropagation()
    return
  }
  if (activeTool.value !== 'select') {
    placeAt(event)
    event.preventDefault()
    event.stopPropagation()
    return
  }
  if (event.button !== 0) {
    return
  }
  const world = toWorld(event)
  if (!world) {
    return
  }
  selection.value = { kind: 'sensor', id: sensor.id }
  drag = {
    kind: 'sensor',
    sensor,
    originPoint: sensor.kind === 'point' ? { ...sensor.position } : { x: 0, y: 0 },
    originFrom: sensor.kind === 'line' ? { ...sensor.from } : { x: 0, y: 0 },
    originTo: sensor.kind === 'line' ? { ...sensor.to } : { x: 0, y: 0 },
    start: world,
  }
  attachDragListeners()
  event.preventDefault()
  event.stopPropagation()
}

function startSensorEndDrag(
  sensor: LineSensor,
  end: 'from' | 'to',
  event: PointerEvent,
) {
  if (isPanGesture(event)) {
    beginPan(event)
    event.stopPropagation()
    return
  }
  const world = toWorld(event)
  if (!world) {
    return
  }
  selection.value = { kind: 'sensor', id: sensor.id }
  drag = {
    kind: 'sensorEnd',
    sensor,
    end,
    origin: { ...sensor[end] },
    start: world,
  }
  attachDragListeners()
  event.preventDefault()
  event.stopPropagation()
}

function startSelectedSensorEnd(end: 'from' | 'to', event: PointerEvent) {
  if (selectedLineSensor.value) {
    startSensorEndDrag(selectedLineSensor.value, end, event)
  }
}

function startSelectedPointDrag(event: PointerEvent) {
  if (selectedPointSensor.value) {
    onSensorPointerDown(selectedPointSensor.value, event)
  }
}

function startVertexDrag(shape: PolygonShape, index: number, event: PointerEvent) {
  if (isPanGesture(event)) {
    beginPan(event)
    event.stopPropagation()
    return
  }
  if (event.button !== 0) {
    return
  }
  const world = toWorld(event)
  if (!world) {
    return
  }
  drag = {
    kind: 'vertex',
    shape,
    index,
    origin: { ...shape.points[index] },
    start: world,
  }
  attachDragListeners()
  event.preventDefault()
  event.stopPropagation()
}

function startCircleRadius(shape: CircleShape, axis: 'x' | 'y', event: PointerEvent) {
  if (isPanGesture(event)) {
    beginPan(event)
    event.stopPropagation()
    return
  }
  drag = { kind: 'circleRadius', shape, axis }
  attachDragListeners()
  event.preventDefault()
  event.stopPropagation()
}

function startTubeNode(shape: TubeShape, index: number, event: PointerEvent) {
  if (isPanGesture(event)) {
    beginPan(event)
    event.stopPropagation()
    return
  }
  const world = toWorld(event)
  if (!world) {
    return
  }
  drag = {
    kind: 'tubeNode',
    shape,
    index,
    origin: cloneShape(shape) as TubeShape,
    start: world,
  }
  attachDragListeners()
  event.preventDefault()
  event.stopPropagation()
}

function startTubeHandle(shape: TubeShape, index: number, event: PointerEvent) {
  if (isPanGesture(event)) {
    beginPan(event)
    event.stopPropagation()
    return
  }
  const world = toWorld(event)
  if (!world) {
    return
  }
  drag = {
    kind: 'tubeHandle',
    shape,
    index,
    origin: { ...shape.handles[index] },
    start: world,
  }
  attachDragListeners()
  event.preventDefault()
  event.stopPropagation()
}

function onWheel(event: WheelEvent) {
  if (drag) {
    return
  }
  const svg = svgRef.value
  if (!svg) {
    return
  }
  const screen = {
    x: clamp(eventScreen(event).x, 0, 1),
    y: clamp(eventScreen(event).y, 0, 1),
  }
  const rect = viewRect.value
  const anchor = {
    x: rect.x + screen.x * rect.width,
    y: rect.y + screen.y * rect.height,
  }
  const factor = Math.exp(-event.deltaY * 0.0015)
  setZoomAt(viewParams.zoom * factor, anchor, screen)
  event.preventDefault()
}

function isTextTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null
  if (!element) {
    return false
  }
  const tag = element.tagName
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    element.isContentEditable
  )
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null
  return isTextTarget(target) || element?.tagName === 'BUTTON'
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    if (sensorLineStart.value) {
      sensorLineStart.value = null
      sensorLineHover.value = null
      return
    }
    if (measureStart.value) {
      measureStart.value = null
      measureEnd.value = null
      return
    }
    selection.value = null
    return
  }
  if ((event.key === 'Delete' || event.key === 'Backspace') && !isTextTarget(event.target)) {
    removeSelection()
    return
  }
  if (event.code === 'Space' && !isInteractiveTarget(event.target)) {
    spaceDown.value = true
    event.preventDefault()
  }
}

function onKeyUp(event: KeyboardEvent) {
  if (event.code === 'Space') {
    spaceDown.value = false
  }
}

watch(activeTool, (tool) => {
  if (tool !== 'sensorLine') {
    sensorLineStart.value = null
    sensorLineHover.value = null
  }
})

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  detachDragListeners()
})
</script>

<template>
  <svg
    ref="svgRef"
    class="scene-overlay"
    :class="cursorClass"
    :viewBox="viewBox"
    preserveAspectRatio="none"
    @pointerdown="onCanvasPointerDown"
    @pointermove="onCanvasPointerMove"
    @pointerleave="sensorLineHover = null"
    @wheel.prevent="onWheel"
  >
    <defs>
      <mask
        v-for="shape in tubes"
        :id="tubeMaskId(shape.id)"
        :key="`mask-${shape.id}`"
        maskUnits="userSpaceOnUse"
        maskContentUnits="userSpaceOnUse"
        x="-2"
        y="-2"
        width="24"
        height="15.25"
      >
        <rect x="-2" y="-2" width="24" height="15.25" fill="white" />
        <path
          :d="tubePath(shape)"
          fill="none"
          stroke="black"
          :stroke-width="shape.width"
          :stroke-linecap="tubeLineCap(shape)"
          stroke-linejoin="round"
        />
      </mask>
    </defs>

    <g class="shape-layer">
      <polygon
        v-for="shape in polygons"
        :key="shape.id"
        :points="polygonPoints(shape)"
        :fill="colorOf(shape.materialId)"
        fill-opacity="0.08"
        :stroke="colorOf(shape.materialId)"
        stroke-opacity="0.55"
        stroke-width="1"
        vector-effect="non-scaling-stroke"
        class="shape shape--polygon"
        :class="{ 'is-selected': isShapeSelected(shape.id) }"
        @pointerdown.stop="onShapePointerDown(shape, $event)"
        @dblclick.stop.prevent="onPolygonDoubleClick(shape, $event)"
      />

      <ellipse
        v-for="shape in circles"
        :key="shape.id"
        :cx="shape.center.x"
        :cy="shape.center.y"
        :rx="shape.radius"
        :ry="shape.radiusY ?? shape.radius"
        :fill="colorOf(shape.materialId)"
        fill-opacity="0.08"
        :stroke="colorOf(shape.materialId)"
        stroke-opacity="0.55"
        stroke-width="1"
        vector-effect="non-scaling-stroke"
        class="shape shape--circle"
        :class="{ 'is-selected': isShapeSelected(shape.id) }"
        @pointerdown.stop="onShapePointerDown(shape, $event)"
      />

      <polygon
        v-for="shape in concaveLenses"
        :key="shape.id"
        :points="concaveLensPoints(shape)"
        :fill="colorOf(shape.materialId)"
        fill-opacity="0.08"
        :stroke="colorOf(shape.materialId)"
        stroke-opacity="0.55"
        stroke-width="1"
        vector-effect="non-scaling-stroke"
        class="shape shape--concave-lens"
        :class="{ 'is-selected': isShapeSelected(shape.id) }"
        @pointerdown.stop="onShapePointerDown(shape, $event)"
      />

      <g v-for="shape in tubes" :key="shape.id">
        <path
          :d="tubePath(shape)"
          fill="none"
          class="tube-contour"
          :stroke="
            isShapeSelected(shape.id) ? 'var(--accent-primary)' : colorOf(shape.materialId)
          "
          stroke-opacity="1"
          :stroke-width="shape.width + contourWidth * 2"
          :mask="`url(#${tubeMaskId(shape.id)})`"
          :stroke-linecap="tubeLineCap(shape)"
          stroke-linejoin="round"
          pointer-events="none"
        />
        <path
          :d="tubePath(shape)"
          fill="none"
          :stroke="colorOf(shape.materialId)"
          stroke-opacity="0.35"
          :stroke-width="shape.width"
          :stroke-linecap="tubeLineCap(shape)"
          stroke-linejoin="round"
          class="tube-body"
          pointer-events="none"
        />
        <path
          :d="tubePath(shape)"
          fill="none"
          stroke="transparent"
          :stroke-width="Math.max(shape.width + contourWidth * 2, 0.24 / zoom)"
          :stroke-linecap="tubeLineCap(shape)"
          stroke-linejoin="round"
          class="tube-hit"
          @pointerdown.stop="onShapePointerDown(shape, $event)"
          @dblclick.stop.prevent="onTubeDoubleClick(shape, $event)"
        />
      </g>
    </g>

    <g class="source-layer">
      <g
        v-for="source in sources"
        :key="source.id"
        class="source"
        :class="{ 'is-selected': isSourceSelected(source.id) }"
        @pointerdown.stop="onSourcePointerDown(source, $event)"
      >
        <circle
          :cx="source.position.x"
          :cy="source.position.y"
          :r="sourceHitRadius"
          fill="transparent"
          class="source-hit"
        />
        <circle
          :cx="source.position.x"
          :cy="source.position.y"
          :r="sourceDotRadius"
          class="source-dot"
        />
        <circle
          :cx="source.position.x"
          :cy="source.position.y"
          :r="sourceRingRadius"
          fill="none"
          class="source-ring"
          vector-effect="non-scaling-stroke"
        />
        <line
          v-if="source.type === 'plane'"
          :x1="sourceLine(source).x1"
          :y1="sourceLine(source).y1"
          :x2="sourceLine(source).x2"
          :y2="sourceLine(source).y2"
          class="source-plane-outline"
          vector-effect="non-scaling-stroke"
        />
        <line
          v-if="source.type === 'plane'"
          :x1="sourceLine(source).x1"
          :y1="sourceLine(source).y1"
          :x2="sourceLine(source).x2"
          :y2="sourceLine(source).y2"
          class="source-plane"
          vector-effect="non-scaling-stroke"
        />
      </g>
    </g>

    <g class="sensor-layer">
      <g
        v-for="sensor in pointSensors"
        :key="sensor.id"
        class="sensor"
        :class="{ 'is-selected': isSensorSelected(sensor.id) }"
        @pointerdown.stop="onSensorPointerDown(sensor, $event)"
      >
        <circle
          :cx="sensor.position.x"
          :cy="sensor.position.y"
          :r="sensorHitRadius"
          fill="transparent"
          class="sensor-hit"
        />
        <circle
          :cx="sensor.position.x"
          :cy="sensor.position.y"
          :r="sensorRingRadius"
          fill="none"
          class="sensor-ring"
          vector-effect="non-scaling-stroke"
        />
        <line
          :x1="sensor.position.x - sensorCrossRadius"
          :y1="sensor.position.y"
          :x2="sensor.position.x + sensorCrossRadius"
          :y2="sensor.position.y"
          class="sensor-cross"
          vector-effect="non-scaling-stroke"
        />
        <line
          :x1="sensor.position.x"
          :y1="sensor.position.y - sensorCrossRadius"
          :x2="sensor.position.x"
          :y2="sensor.position.y + sensorCrossRadius"
          class="sensor-cross"
          vector-effect="non-scaling-stroke"
        />
        <circle
          :cx="sensor.position.x"
          :cy="sensor.position.y"
          :r="sensorDotRadius"
          class="sensor-dot"
        />
      </g>

      <g
        v-for="decor in lineSensorDecor"
        :key="decor.sensor.id"
        class="sensor"
        :class="{ 'is-selected': isSensorSelected(decor.sensor.id) }"
        @pointerdown.stop="onSensorPointerDown(decor.sensor, $event)"
      >
        <line
          :x1="decor.sensor.from.x"
          :y1="decor.sensor.from.y"
          :x2="decor.sensor.to.x"
          :y2="decor.sensor.to.y"
          stroke="transparent"
          :stroke-width="sensorHitWidth"
          class="sensor-hit"
        />
        <line
          :x1="decor.sensor.from.x"
          :y1="decor.sensor.from.y"
          :x2="decor.sensor.to.x"
          :y2="decor.sensor.to.y"
          class="sensor-line"
          stroke-dasharray="6 4"
        />
        <line
          :x1="decor.fromTick.x1"
          :y1="decor.fromTick.y1"
          :x2="decor.fromTick.x2"
          :y2="decor.fromTick.y2"
          class="sensor-tick"
          vector-effect="non-scaling-stroke"
        />
        <line
          :x1="decor.toTick.x1"
          :y1="decor.toTick.y1"
          :x2="decor.toTick.x2"
          :y2="decor.toTick.y2"
          class="sensor-tick"
          vector-effect="non-scaling-stroke"
        />
      </g>
    </g>

    <g v-if="sensorLineStart" class="sensor-preview">
      <line
        v-if="sensorLineHover"
        :x1="sensorLineStart.x"
        :y1="sensorLineStart.y"
        :x2="sensorLineHover.x"
        :y2="sensorLineHover.y"
        class="sensor-line sensor-line--preview"
        stroke-dasharray="6 4"
        vector-effect="non-scaling-stroke"
      />
      <circle
        :cx="sensorLineStart.x"
        :cy="sensorLineStart.y"
        :r="sensorDotRadius"
        class="sensor-dot"
      />
    </g>

    <g v-if="handlesVisible && selectedPointSensor" class="handle-layer">
      <circle
        :cx="selectedPointSensor.position.x"
        :cy="selectedPointSensor.position.y"
        :r="sensorRingRadius"
        fill="none"
        class="handle handle--sensor-ring"
        vector-effect="non-scaling-stroke"
        @pointerdown.stop="startSelectedPointDrag($event)"
      />
    </g>

    <g v-if="handlesVisible && selectedLineSensor" class="handle-layer">
      <circle
        :cx="selectedLineSensor.from.x"
        :cy="selectedLineSensor.from.y"
        :r="vertexRadius"
        class="handle handle--sensor-end"
        @pointerdown.stop="startSelectedSensorEnd('from', $event)"
      />
      <circle
        :cx="selectedLineSensor.to.x"
        :cy="selectedLineSensor.to.y"
        :r="vertexRadius"
        class="handle handle--sensor-end"
        @pointerdown.stop="startSelectedSensorEnd('to', $event)"
      />
    </g>

    <g v-if="handlesVisible && selectedPolygon" class="handle-layer">
      <circle
        v-for="(point, index) in selectedPolygon.points"
        :key="`v-${index}`"
        :cx="point.x"
        :cy="point.y"
        :r="vertexRadius"
        class="handle handle--vertex"
        @pointerdown.stop="startVertexDrag(selectedPolygon, index, $event)"
        @dblclick.stop.prevent="deletePolygonVertex(selectedPolygon, index, $event)"
        @contextmenu.stop.prevent="deletePolygonVertex(selectedPolygon, index, $event)"
      >
        <title>{{ t('deletePolygonPoint') }}</title>
      </circle>
      <g
        v-for="(point, segment) in polygonInsertPoints"
        :key="`add-p-${segment}`"
        class="polygon-insert"
      >
        <circle
          :cx="point.x"
          :cy="point.y"
          :r="insertRadius"
          class="handle handle--insert"
          @pointerdown.stop.prevent="insertPolygonSegmentPoint(selectedPolygon, segment, $event)"
        >
          <title>{{ t('addPolygonPoint') }}</title>
        </circle>
        <line
          :x1="point.x - insertRadius * 0.55"
          :y1="point.y"
          :x2="point.x + insertRadius * 0.55"
          :y2="point.y"
          class="insert-mark"
          vector-effect="non-scaling-stroke"
        />
        <line
          :x1="point.x"
          :y1="point.y - insertRadius * 0.55"
          :x2="point.x"
          :y2="point.y + insertRadius * 0.55"
          class="insert-mark"
          vector-effect="non-scaling-stroke"
        />
      </g>
    </g>

    <g v-if="handlesVisible && selectedCircle" class="handle-layer">
      <circle
        :cx="selectedCircle.center.x"
        :cy="selectedCircle.center.y"
        :r="vertexRadius"
        class="handle handle--center"
        @pointerdown.stop="onShapePointerDown(selectedCircle, $event)"
      />
      <circle
        :cx="selectedCircle.center.x + selectedCircle.radius"
        :cy="selectedCircle.center.y"
        :r="handleRadius"
        class="handle handle--control"
        @pointerdown.stop="startCircleRadius(selectedCircle, 'x', $event)"
      />
      <circle
        :cx="selectedCircle.center.x"
        :cy="selectedCircle.center.y + (selectedCircle.radiusY ?? selectedCircle.radius)"
        :r="handleRadius"
        class="handle handle--control"
        @pointerdown.stop="startCircleRadius(selectedCircle, 'y', $event)"
      />
    </g>

    <g v-if="handlesVisible && selectedTube" class="handle-layer">
      <line
        v-for="(handle, index) in selectedTube.handles"
        :key="`l-${index}`"
        :x1="handleAnchor(selectedTube, index).x"
        :y1="handleAnchor(selectedTube, index).y"
        :x2="handle.x"
        :y2="handle.y"
        class="handle-link"
        vector-effect="non-scaling-stroke"
      />
      <circle
        v-for="(node, index) in selectedTube.nodes"
        :key="`n-${index}`"
        :cx="node.x"
        :cy="node.y"
        :r="vertexRadius"
        class="handle handle--vertex"
        @pointerdown.stop="startTubeNode(selectedTube, index, $event)"
      />
      <circle
        v-for="(handle, index) in selectedTube.handles"
        :key="`h-${index}`"
        :cx="handle.x"
        :cy="handle.y"
        :r="handleRadius"
        class="handle handle--control"
        @pointerdown.stop="startTubeHandle(selectedTube, index, $event)"
      />
      <g
        v-for="(point, segment) in tubeInsertPoints"
        :key="`add-${segment}`"
        class="tube-insert"
      >
        <circle
          :cx="point.x"
          :cy="point.y"
          :r="insertRadius"
          class="handle handle--insert"
          @pointerdown.stop.prevent="insertSegmentPoint(selectedTube, segment, $event)"
        >
          <title>{{ t('addTubePoint') }}</title>
        </circle>
        <line
          :x1="point.x - insertRadius * 0.55"
          :y1="point.y"
          :x2="point.x + insertRadius * 0.55"
          :y2="point.y"
          class="insert-mark"
          vector-effect="non-scaling-stroke"
        />
        <line
          :x1="point.x"
          :y1="point.y - insertRadius * 0.55"
          :x2="point.x"
          :y2="point.y + insertRadius * 0.55"
          class="insert-mark"
          vector-effect="non-scaling-stroke"
        />
      </g>
    </g>

    <g v-if="measureStart" class="measure-layer">
      <line
        v-if="measureEnd"
        :x1="measureStart.x"
        :y1="measureStart.y"
        :x2="measureEnd.x"
        :y2="measureEnd.y"
        class="measure-outline"
        vector-effect="non-scaling-stroke"
      />
      <line
        v-if="measureEnd"
        :x1="measureStart.x"
        :y1="measureStart.y"
        :x2="measureEnd.x"
        :y2="measureEnd.y"
        class="measure-line"
        vector-effect="non-scaling-stroke"
      />
      <circle :cx="measureStart.x" :cy="measureStart.y" :r="handleRadius" class="measure-point" />
      <circle
        v-if="measureEnd"
        :cx="measureEnd.x"
        :cy="measureEnd.y"
        :r="handleRadius"
        class="measure-point"
      />
      <text
        v-if="measureEnd"
        :x="measureMidpoint.x"
        :y="measureMidpoint.y - 0.2 / zoom"
        :font-size="0.34 / zoom"
        :stroke-width="0.08 / zoom"
        class="measure-label"
        text-anchor="middle"
      >
        {{ measureDistance.toFixed(2) }} µm
      </text>
    </g>
  </svg>
</template>

<style scoped>
.scene-overlay {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  touch-action: none;
  user-select: none;
}

.scene-overlay.is-crosshair,
.scene-overlay.is-crosshair * {
  cursor: crosshair;
}

.scene-overlay.is-grab,
.scene-overlay.is-grab * {
  cursor: grab;
}

.scene-overlay.is-grabbing,
.scene-overlay.is-grabbing * {
  cursor: grabbing;
}

.shape {
  cursor: move;
}

.shape--polygon.is-selected,
.shape--circle.is-selected,
.shape--concave-lens.is-selected {
  stroke: var(--accent-primary);
  stroke-opacity: 1;
  stroke-width: 2;
}

.tube-hit {
  cursor: move;
}

.tube-contour,
.tube-body {
  pointer-events: none;
}

.source {
  cursor: move;
}

.source-hit {
  pointer-events: all;
}

.source-dot {
  fill: var(--accent-primary);
  pointer-events: none;
}

.source-ring {
  stroke: var(--accent-primary);
  stroke-opacity: 0.55;
  stroke-width: 1;
  pointer-events: none;
}

.source.is-selected .source-ring {
  stroke-opacity: 1;
  stroke-width: 2;
}

.source-plane {
  stroke: var(--accent-primary);
  stroke-opacity: 0.8;
  stroke-width: 1;
  pointer-events: none;
}

.source-plane-outline {
  stroke: var(--contour);
  stroke-width: 2;
  pointer-events: none;
}

.sensor {
  cursor: move;
}

.sensor-hit {
  pointer-events: stroke;
}

.sensor-layer .sensor-hit {
  pointer-events: all;
}

.sensor-ring {
  stroke: var(--sensor);
  stroke-opacity: 0.75;
  stroke-width: 1;
  pointer-events: none;
}

.sensor-cross {
  stroke: var(--sensor);
  stroke-opacity: 0.55;
  stroke-width: 1;
  pointer-events: none;
}

.sensor-dot {
  fill: var(--sensor);
  pointer-events: none;
}

.sensor-line {
  stroke: var(--sensor);
  stroke-opacity: 0.75;
  stroke-width: 1.5;
  stroke-linecap: round;
  pointer-events: none;
  vector-effect: non-scaling-stroke;
}

.sensor-tick {
  stroke: var(--sensor);
  stroke-opacity: 0.7;
  stroke-width: 1.5;
  pointer-events: none;
}

.sensor.is-selected .sensor-ring,
.sensor.is-selected .sensor-cross {
  stroke-opacity: 1;
  stroke-width: 2;
}

.sensor.is-selected .sensor-line {
  stroke-opacity: 1;
  stroke-width: 2;
}

.sensor-preview {
  pointer-events: none;
}

.sensor-line--preview {
  stroke-opacity: 0.9;
  stroke-dasharray: 5 4;
}

.handle--sensor-end {
  fill: var(--sensor);
}

.handle--sensor-ring {
  fill: none;
  stroke: var(--sensor);
  stroke-width: 2;
  cursor: move;
}

.handle {
  fill: var(--accent-primary);
  stroke: var(--bg-viewport);
  stroke-width: 1;
  vector-effect: non-scaling-stroke;
  cursor: pointer;
}

.handle--control {
  fill: var(--text);
}

.handle--insert {
  fill: var(--bg-panel);
  stroke: var(--accent-primary);
  stroke-width: 1.5;
}

.insert-mark {
  stroke: var(--accent-primary);
  stroke-width: 1.5;
  pointer-events: none;
}

.handle-layer,
.measure-layer {
  pointer-events: none;
}

.handle-layer .handle {
  pointer-events: all;
}

.handle-link {
  stroke: var(--accent-primary);
  stroke-opacity: 0.45;
  stroke-width: 1;
  pointer-events: none;
}

.measure-line {
  stroke: var(--accent-primary);
  stroke-width: 1.5;
  stroke-dasharray: 5 4;
  pointer-events: none;
}

.measure-outline {
  stroke: var(--contour);
  stroke-width: 2.5;
  pointer-events: none;
}

.measure-point {
  fill: var(--accent-primary);
  stroke: var(--bg-viewport);
  stroke-width: 1;
  pointer-events: none;
}

.measure-label {
  fill: var(--accent-primary);
  stroke: var(--bg-viewport);
  paint-order: stroke;
  font-family: var(--font-display);
  pointer-events: none;
}
</style>

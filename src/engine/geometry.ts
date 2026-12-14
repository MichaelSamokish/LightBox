import type { CircleShape, ConcaveLensShape, Shape, TubeShape, Vec2 } from './types'

export interface ShapeRange {
  start: number
  count: number
}

export interface BakeGeometry {
  vertices: ArrayBuffer
  ranges: ShapeRange[]
}

const VERTEX_BYTES = 12

class VertexSink {
  readonly xs: number[] = []
  readonly ys: number[] = []
  readonly material: number[] = []

  get count(): number {
    return this.xs.length
  }

  push(x: number, y: number, materialId: number): void {
    this.xs.push(x)
    this.ys.push(y)
    this.material.push(materialId)
  }

  triangle(a: Vec2, b: Vec2, c: Vec2, materialId: number): void {
    this.push(a.x, a.y, materialId)
    this.push(b.x, b.y, materialId)
    this.push(c.x, c.y, materialId)
  }

  toBuffer(): ArrayBuffer {
    const buffer = new ArrayBuffer(this.xs.length * VERTEX_BYTES)
    const f32 = new Float32Array(buffer)
    const u32 = new Uint32Array(buffer)
    for (let i = 0; i < this.xs.length; i++) {
      f32[i * 3 + 0] = this.xs[i]
      f32[i * 3 + 1] = this.ys[i]
      u32[i * 3 + 2] = this.material[i]
    }
    return buffer
  }
}

export function buildBakeGeometry(shapes: Shape[], dx: number): BakeGeometry {
  const sink = new VertexSink()
  const ranges: ShapeRange[] = []

  for (const shape of shapes) {
    const start = sink.count
    const materialId = Math.round(shape.materialId)
    switch (shape.kind) {
      case 'polygon':
        addPolygon(sink, shape.points, materialId)
        break
      case 'circle':
        addCircle(sink, shape, dx, materialId)
        break
      case 'tube':
        addTube(sink, shape, dx, materialId)
        break
      case 'concaveLens':
        addConcaveLens(sink, shape, dx, materialId)
        break
    }
    const count = sink.count - start
    if (count > 0) {
      ranges.push({ start, count })
    }
  }

  return { vertices: sink.toBuffer(), ranges }
}

function addPolygon(sink: VertexSink, rawPoints: Vec2[], materialId: number): void {
  const points = dedupe(rawPoints)
  if (points.length < 3) {
    return
  }
  const indices = triangulate(points)
  for (let i = 0; i + 2 < indices.length; i += 3) {
    sink.triangle(
      points[indices[i]],
      points[indices[i + 1]],
      points[indices[i + 2]],
      materialId,
    )
  }
}

function addCircle(
  sink: VertexSink,
  shape: CircleShape,
  dx: number,
  materialId: number,
): void {
  const rx = Math.max(shape.radius, dx * 0.5)
  const ry = Math.max(shape.radiusY ?? shape.radius, dx * 0.5)
  const rTexels = Math.max(rx, ry) / Math.max(dx, 1e-9)
  const segments = clamp(Math.ceil(Math.PI * Math.sqrt(Math.max(rTexels, 1))), 16, 512)
  const center = shape.center
  let prev = { x: center.x + rx, y: center.y }
  for (let i = 1; i <= segments; i++) {
    const angle = (i / segments) * Math.PI * 2
    const next = { x: center.x + Math.cos(angle) * rx, y: center.y + Math.sin(angle) * ry }
    sink.triangle(center, prev, next, materialId)
    prev = next
  }
}

/** Builds the closed outline of a lens, top-to-bottom around the shape. */
export function concaveLensOutline(shape: ConcaveLensShape, segments = 32): Vec2[] {
  const halfHeight = Math.max(shape.height, 1e-4) / 2
  const halfCenter = Math.max(shape.thickness, 1e-4) / 2
  const points: Vec2[] = []
  const halfAt = (u: number) => Math.max(halfCenter + shape.curvature * u * u, 1e-4)
  for (let i = 0; i <= segments; i++) {
    const u = -1 + (2 * i) / segments
    points.push({
      x: shape.center.x - halfAt(u),
      y: shape.center.y + u * halfHeight,
    })
  }
  for (let i = segments; i >= 0; i--) {
    const u = -1 + (2 * i) / segments
    points.push({
      x: shape.center.x + halfAt(u),
      y: shape.center.y + u * halfHeight,
    })
  }
  return points
}

function addConcaveLens(
  sink: VertexSink,
  shape: ConcaveLensShape,
  dx: number,
  materialId: number,
): void {
  const edgeThickness = Math.max(shape.thickness + 2 * shape.curvature, 1e-4)
  const rTexels = Math.max(shape.height, shape.thickness, edgeThickness) / Math.max(dx, 1e-9)
  const segments = clamp(Math.ceil(Math.PI * Math.sqrt(Math.max(rTexels, 1))), 16, 128)
  addPolygon(sink, concaveLensOutline(shape, segments), materialId)
}

function addTube(sink: VertexSink, shape: TubeShape, dx: number, materialId: number): void {
  const nodes = shape.nodes
  const handles = shape.handles
  if (nodes.length < 2 || handles.length < (nodes.length - 1) * 2) {
    return
  }

  // A tube narrower than two texels would disappear after nearest sampling.
  const radius = Math.max(shape.width * 0.5, dx)
  const polyline: Vec2[] = []
  const step = Math.max(dx * 2, 1e-4)

  for (let segment = 0; segment < nodes.length - 1; segment++) {
    const p0 = nodes[segment]
    const p1 = handles[segment * 2]
    const p2 = handles[segment * 2 + 1]
    const p3 = nodes[segment + 1]
    const roughLength =
      distance(p0, p1) + distance(p1, p2) + distance(p2, p3)
    const samples = clamp(Math.ceil(roughLength / step), 4, 160)
    const from = segment === 0 ? 0 : 1
    for (let i = from; i <= samples; i++) {
      polyline.push(cubicAt(p0, p1, p2, p3, i / samples))
    }
  }

  stampPolyline(sink, polyline, radius, materialId, shape.cap !== 'flat')
}

function stampPolyline(
  sink: VertexSink,
  points: Vec2[],
  radius: number,
  materialId: number,
  roundedEnds: boolean,
): void {
  const clean: Vec2[] = []
  for (const point of points) {
    const last = clean[clean.length - 1]
    if (!last || distance(last, point) > 1e-6) {
      clean.push(point)
    }
  }
  if (clean.length === 0) {
    return
  }
  if (clean.length === 1) {
    if (roundedEnds) {
      addDisk(sink, clean[0], radius, materialId)
    }
    return
  }

  for (let i = 0; i + 1 < clean.length; i++) {
    const a = clean[i]
    const b = clean[i + 1]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const length = Math.hypot(dx, dy)
    if (length < 1e-9) {
      continue
    }
    const nx = (-dy / length) * radius
    const ny = (dx / length) * radius
    const a1 = { x: a.x + nx, y: a.y + ny }
    const a2 = { x: a.x - nx, y: a.y - ny }
    const b1 = { x: b.x + nx, y: b.y + ny }
    const b2 = { x: b.x - nx, y: b.y - ny }
    sink.triangle(a1, a2, b1, materialId)
    sink.triangle(a2, b2, b1, materialId)
  }

  // Round joints; end caps are optional so flat/butt ends stay square.
  const lastIndex = clean.length - 1
  for (let index = 0; index < clean.length; index++) {
    const isEnd = index === 0 || index === lastIndex
    if (isEnd && !roundedEnds) {
      continue
    }
    addDisk(sink, clean[index], radius, materialId)
  }
}

function addDisk(sink: VertexSink, center: Vec2, radius: number, materialId: number): void {
  const segments = 10
  let prev = { x: center.x + radius, y: center.y }
  for (let i = 1; i <= segments; i++) {
    const angle = (i / segments) * Math.PI * 2
    const next = {
      x: center.x + Math.cos(angle) * radius,
      y: center.y + Math.sin(angle) * radius,
    }
    sink.triangle(center, prev, next, materialId)
    prev = next
  }
}

function cubicAt(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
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

function triangulate(points: Vec2[]): number[] {
  const count = points.length
  if (count < 3) {
    return []
  }
  const result: number[] = []
  const indices = Array.from({ length: count }, (_, index) => index)
  if (signedArea(points) < 0) {
    indices.reverse()
  }

  let guard = count * count
  while (indices.length > 3 && guard-- > 0) {
    let clipped = false
    for (let i = 0; i < indices.length; i++) {
      const i0 = indices[(i + indices.length - 1) % indices.length]
      const i1 = indices[i]
      const i2 = indices[(i + 1) % indices.length]
      const a = points[i0]
      const b = points[i1]
      const c = points[i2]
      if (cross(b.x - a.x, b.y - a.y, c.x - b.x, c.y - b.y) <= 0) {
        continue
      }
      let contains = false
      for (const index of indices) {
        if (index === i0 || index === i1 || index === i2) {
          continue
        }
        if (pointInTriangle(points[index], a, b, c)) {
          contains = true
          break
        }
      }
      if (contains) {
        continue
      }
      result.push(i0, i1, i2)
      indices.splice(i, 1)
      clipped = true
      break
    }
    if (!clipped) {
      break
    }
  }

  if (indices.length === 3) {
    result.push(indices[0], indices[1], indices[2])
  }
  if (result.length === 0) {
    for (let i = 1; i + 1 < count; i++) {
      result.push(0, i, i + 1)
    }
  }
  return result
}

function pointInTriangle(p: Vec2, a: Vec2, b: Vec2, c: Vec2): boolean {
  const d1 = cross(b.x - a.x, b.y - a.y, p.x - a.x, p.y - a.y)
  const d2 = cross(c.x - b.x, c.y - b.y, p.x - b.x, p.y - b.y)
  const d3 = cross(a.x - c.x, a.y - c.y, p.x - c.x, p.y - c.y)
  const hasNegative = d1 < 0 || d2 < 0 || d3 < 0
  const hasPositive = d1 > 0 || d2 > 0 || d3 > 0
  return !(hasNegative && hasPositive)
}

function signedArea(points: Vec2[]): number {
  let area = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    const b = points[(i + 1) % points.length]
    area += a.x * b.y - b.x * a.y
  }
  return area * 0.5
}

function dedupe(points: Vec2[]): Vec2[] {
  const clean: Vec2[] = []
  for (const point of points) {
    const last = clean[clean.length - 1]
    if (!last || distance(last, point) > 1e-6) {
      clean.push(point)
    }
  }
  if (clean.length > 1 && distance(clean[0], clean[clean.length - 1]) <= 1e-6) {
    clean.pop()
  }
  return clean
}

function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function cross(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

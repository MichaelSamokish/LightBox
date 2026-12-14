import { Baker } from './bake'
import {
  ADAPTIVE_FRAME_MS,
  MATERIAL_SLOTS,
  MAX_DPR,
  MAX_SOURCES,
  MAX_STEPS_PER_FRAME,
  PROBE_INTERVAL_FRAMES,
  RESOLUTIONS,
  STATS_INTERVAL_MS,
  STEPS_PER_REFERENCE_PERIOD,
  STEP_PER_REFERENCE,
  dxUm,
  resolutionSize,
} from './config'
import { createDeviceContext, createShaderModule, type DeviceContext } from './device'
import { GPUBufferUsage, GPUShaderStage, GPUTextureUsage } from './gpu'
import {
  MATERIAL_STRIDE,
  SOURCE_FLOATS,
  STEP_SLOT_BYTES,
  STEP_UBO_BYTES,
  VIEW_UBO_BYTES,
  defaultSimParams,
  defaultViewParams,
  writeMaterialLut,
  writeSources,
  writeStepUniforms,
  writeViewUniforms,
} from './params'
import { ProbeRunner } from './probes'
import { StatsCollector } from './stats'
import type {
  EngineOptions,
  Material,
  ProbeReadback,
  ProbeSet,
  ResolutionPreset,
  Shape,
  SimParams,
  Source,
  Stats,
  ViewParams,
} from './types'
import { EngineError } from './types'
import commonShader from './shaders/common.wgsl?raw'
import presentShader from './shaders/present.wgsl?raw'
import resetShader from './shaders/reset.wgsl?raw'
import stepShader from './shaders/step.wgsl?raw'

const STEP_CODE = `${commonShader}\n${stepShader}`
const PRESENT_CODE = `${commonShader}\n${presentShader}`
const WORKGROUP = 8
const NOISE_SIZE = 256

function noiseTextureData(size: number): Uint8Array {
  let state = 0x9e3779b9
  const data = new Uint8Array(size * size)
  for (let i = 0; i < data.length; i++) {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    data[i] = ((t ^ (t >>> 14)) >>> 0) & 0xff
  }
  return data
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

export class WaveEngine {
  private readonly canvas: HTMLCanvasElement
  private readonly onError?: (error: EngineError) => void

  private contextInfo: DeviceContext | null = null
  private device!: GPUDevice
  private format!: GPUTextureFormat

  private stepBgl!: GPUBindGroupLayout
  private presentBgl!: GPUBindGroupLayout
  private resetBgl!: GPUBindGroupLayout
  private stepPipeline!: GPUComputePipeline
  private resetPipeline!: GPUComputePipeline
  private presentPipeline!: GPURenderPipeline

  private noiseTexture!: GPUTexture
  private noiseSampler!: GPUSampler
  private stepUniformBuffer!: GPUBuffer
  private viewUniformBuffer!: GPUBuffer
  private materialBuffer!: GPUBuffer
  private sourceBuffer!: GPUBuffer

  private baker: Baker | null = null
  private probes: ProbeRunner | null = null

  private readonly uTextures: GPUTexture[] = []
  private readonly iTextures: GPUTexture[] = []
  private uViews: GPUTextureView[] = []
  private iViews: GPUTextureView[] = []
  private stepBindGroups: GPUBindGroup[] = []
  private presentBindGroups: GPUBindGroup[] = []
  private resetBindGroups: GPUBindGroup[] = []

  private readonly stepUniformData = new Float32Array(
    (MAX_STEPS_PER_FRAME * STEP_SLOT_BYTES) / 4,
  )
  private readonly stepUniformU32 = new Uint32Array(this.stepUniformData.buffer)
  private readonly viewUniformData = new Float32Array(VIEW_UBO_BYTES / 4)
  private readonly viewUniformU32 = new Uint32Array(this.viewUniformData.buffer)
  private readonly materialData = new Float32Array(
    (MATERIAL_SLOTS * MATERIAL_STRIDE) / 4,
  )
  private readonly sourceData = new Float32Array(MAX_SOURCES * SOURCE_FLOATS)

  private resolution: ResolutionPreset = '1080p'
  private gridWidth = 1
  private gridHeight = 1
  private workgroupsX = 1
  private workgroupsY = 1

  private materialList: Material[] = []
  private shapes: Shape[] = []
  private sources: Source[] = []
  private sourceCount = 0
  private probeSet: ProbeSet = {}
  private params: SimParams = defaultSimParams()
  private view: ViewParams = defaultViewParams()

  private playing = true
  private ready = false
  private disposed = false
  private recreated = false
  private raf = 0

  private lastFrameTime = 0
  private frameMsEma = 16.7
  private accumulator = 0
  private timeRef = 0
  private stepState = 0
  private intensityState = 0
  private frameIndex = 0
  private bakeDirty = true
  private needsPresent = true

  private canvasWidth = 0
  private canvasHeight = 0

  private readonly stats = new StatsCollector()
  private readonly statsListeners = new Set<(stats: Stats) => void>()
  private readonly probeListeners = new Set<(readback: ProbeReadback) => void>()
  private lastStatsAt = 0

  private constructor(canvas: HTMLCanvasElement, options: EngineOptions) {
    this.canvas = canvas
    this.onError = options.onError
  }

  static async create(
    canvas: HTMLCanvasElement,
    options: EngineOptions = {},
  ): Promise<WaveEngine> {
    const engine = new WaveEngine(canvas, options)
    try {
      await engine.init(options)
      return engine
    } catch (error) {
      engine.dispose()
      throw error
    }
  }

  private async init(options: EngineOptions): Promise<void> {
    this.contextInfo = await createDeviceContext(this.canvas)
    this.device = this.contextInfo.device
    this.format = this.contextInfo.format
    this.installDeviceHandlers()

    this.params = { ...defaultSimParams(), ...options.params }
    this.view = { ...defaultViewParams(), ...options.view }
    this.materialList = (options.materials ?? []).map((material) => ({ ...material }))
    this.shapes = (options.shapes ?? []).map((shape) => ({ ...shape }))
    this.sources = (options.sources ?? []).map((source) => ({ ...source }))
    this.probeSet = options.probes ?? {}
    this.resolution = options.resolution ?? '1080p'
    this.playing = options.autoplay !== false

    this.device.pushErrorScope('validation')
    let setupError: unknown = null
    try {
      this.createStaticResources()
      this.createPipelines()
      this.createResolutionResources()
      this.writeStaticState()
      this.resize()
    } catch (error) {
      setupError = error
    }
    const validation = await this.device.popErrorScope()

    if (setupError) {
      throw setupError
    }
    if (validation) {
      throw new EngineError('init', validation.message)
    }

    this.ready = true
    this.lastFrameTime = performance.now()
    this.emitStats()
    this.raf = requestAnimationFrame(this.loop)
  }

  // ---------------------------------------------------------------- resources

  private installDeviceHandlers(): void {
    this.device.onuncapturederror = (event) => {
      console.error('[LightBox] uncaught WebGPU error', event.error)
      this.onError?.(new EngineError('init', event.error.message))
    }
    void this.device.lost.then((info) => this.handleDeviceLost(info))
  }

  private createStaticResources(): void {
    const device = this.device

    this.noiseSampler = device.createSampler({
      label: 'noise-sampler',
      addressModeU: 'repeat',
      addressModeV: 'repeat',
      magFilter: 'linear',
      minFilter: 'linear',
      mipmapFilter: 'nearest',
    })

    this.noiseTexture = device.createTexture({
      label: 'noise-texture',
      size: { width: NOISE_SIZE, height: NOISE_SIZE, depthOrArrayLayers: 1 },
      format: 'r8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
    })
    device.queue.writeTexture(
      { texture: this.noiseTexture },
      noiseTextureData(NOISE_SIZE),
      { bytesPerRow: NOISE_SIZE, rowsPerImage: NOISE_SIZE },
      { width: NOISE_SIZE, height: NOISE_SIZE, depthOrArrayLayers: 1 },
    )

    this.stepUniformBuffer = device.createBuffer({
      label: 'step-uniforms',
      size: MAX_STEPS_PER_FRAME * STEP_SLOT_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
    this.viewUniformBuffer = device.createBuffer({
      label: 'view-uniforms',
      size: VIEW_UBO_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
    this.materialBuffer = device.createBuffer({
      label: 'material-lut',
      size: MATERIAL_SLOTS * MATERIAL_STRIDE,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    })
    this.sourceBuffer = device.createBuffer({
      label: 'sources',
      size: MAX_SOURCES * SOURCE_FLOATS * 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    })

    this.baker = new Baker(device, (message) => this.reportShaderError(message))
    this.probes = new ProbeRunner(device, (message) => this.reportShaderError(message))
  }

  private createPipelines(): void {
    const device = this.device

    const stepModule = createShaderModule(device, STEP_CODE, 'step.wgsl', (message) =>
      this.reportShaderError(message),
    )
    this.stepBgl = device.createBindGroupLayout({
      label: 'step-layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.COMPUTE,
          texture: { sampleType: 'unfilterable-float', viewDimension: '2d' },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.COMPUTE,
          texture: { sampleType: 'unfilterable-float', viewDimension: '2d' },
        },
        {
          binding: 2,
          visibility: GPUShaderStage.COMPUTE,
          texture: { sampleType: 'unfilterable-float', viewDimension: '2d' },
        },
        {
          binding: 3,
          visibility: GPUShaderStage.COMPUTE,
          texture: { sampleType: 'uint', viewDimension: '2d' },
        },
        {
          binding: 4,
          visibility: GPUShaderStage.COMPUTE,
          texture: { sampleType: 'float', viewDimension: '2d' },
        },
        {
          binding: 5,
          visibility: GPUShaderStage.COMPUTE,
          sampler: { type: 'filtering' },
        },
        {
          binding: 6,
          visibility: GPUShaderStage.COMPUTE,
          buffer: {
            type: 'uniform',
            hasDynamicOffset: true,
            minBindingSize: STEP_UBO_BYTES,
          },
        },
        {
          binding: 7,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage', minBindingSize: MATERIAL_SLOTS * MATERIAL_STRIDE },
        },
        {
          binding: 8,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage', minBindingSize: MAX_SOURCES * SOURCE_FLOATS * 4 },
        },
        {
          binding: 9,
          visibility: GPUShaderStage.COMPUTE,
          storageTexture: { access: 'write-only', format: 'r32float', viewDimension: '2d' },
        },
        {
          binding: 10,
          visibility: GPUShaderStage.COMPUTE,
          storageTexture: { access: 'write-only', format: 'r32float', viewDimension: '2d' },
        },
      ],
    })

    this.stepPipeline = device.createComputePipeline({
      label: 'step-pipeline',
      layout: device.createPipelineLayout({ bindGroupLayouts: [this.stepBgl] }),
      compute: { module: stepModule, entryPoint: 'main' },
    })

    const resetModule = createShaderModule(device, resetShader, 'reset.wgsl', (message) =>
      this.reportShaderError(message),
    )
    this.resetBgl = device.createBindGroupLayout({
      label: 'reset-layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.COMPUTE,
          storageTexture: {
            access: 'write-only',
            format: 'r32float',
            viewDimension: '2d',
          },
        },
      ],
    })
    this.resetPipeline = device.createComputePipeline({
      label: 'reset-pipeline',
      layout: device.createPipelineLayout({ bindGroupLayouts: [this.resetBgl] }),
      compute: { module: resetModule, entryPoint: 'main' },
    })

    const presentModule = createShaderModule(device, PRESENT_CODE, 'present.wgsl', (message) =>
      this.reportShaderError(message),
    )
    this.presentBgl = device.createBindGroupLayout({
      label: 'present-layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.FRAGMENT,
          texture: { sampleType: 'unfilterable-float', viewDimension: '2d' },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.FRAGMENT,
          texture: { sampleType: 'unfilterable-float', viewDimension: '2d' },
        },
        {
          binding: 2,
          visibility: GPUShaderStage.FRAGMENT,
          texture: { sampleType: 'uint', viewDimension: '2d' },
        },
        {
          binding: 3,
          visibility: GPUShaderStage.FRAGMENT,
          buffer: { type: 'uniform', minBindingSize: VIEW_UBO_BYTES },
        },
        {
          binding: 4,
          visibility: GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage', minBindingSize: MATERIAL_SLOTS * MATERIAL_STRIDE },
        },
      ],
    })
    this.presentPipeline = device.createRenderPipeline({
      label: 'present-pipeline',
      layout: device.createPipelineLayout({ bindGroupLayouts: [this.presentBgl] }),
      vertex: { module: presentModule, entryPoint: 'vertexMain' },
      fragment: {
        module: presentModule,
        entryPoint: 'fragmentMain',
        targets: [{ format: this.format }],
      },
      primitive: { topology: 'triangle-list' },
    })
  }

  private createResolutionResources(): void {
    this.destroyField()
    const { width, height } = resolutionSize(this.resolution)
    this.gridWidth = width
    this.gridHeight = height
    this.workgroupsX = Math.ceil(width / WORKGROUP)
    this.workgroupsY = Math.ceil(height / WORKGROUP)

    const device = this.device
    const size = { width, height, depthOrArrayLayers: 1 }
    for (let index = 0; index < 3; index++) {
      this.uTextures.push(
        device.createTexture({
          label: `field-u-${index}`,
          size,
          format: 'r32float',
          usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
        }),
      )
    }
    for (let index = 0; index < 2; index++) {
      this.iTextures.push(
        device.createTexture({
          label: `field-intensity-${index}`,
          size,
          format: 'r32float',
          usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING,
        }),
      )
    }

    this.baker?.setTarget(width, height)
    this.baker?.setShapes(this.shapes, dxUm(this.resolution))
    this.probes?.setGrid(width, height)
    this.rebuildBindGroups()

    this.timeRef = 0
    this.stepState = 0
    this.intensityState = 0
    this.accumulator = 0
    this.resetFields()
    this.bakeDirty = true
    this.needsPresent = true
  }

  private destroyField(): void {
    for (const texture of this.uTextures) {
      texture.destroy()
    }
    for (const texture of this.iTextures) {
      texture.destroy()
    }
    this.uTextures.length = 0
    this.iTextures.length = 0
    this.uViews = []
    this.iViews = []
    this.stepBindGroups = []
    this.presentBindGroups = []
    this.resetBindGroups = []
  }

  private rebuildBindGroups(): void {
    const device = this.device
    this.uViews = this.uTextures.map((texture) => texture.createView())
    this.iViews = this.iTextures.map((texture) => texture.createView())
    const idView = this.baker?.targetView
    if (!idView) {
      return
    }
    const noiseView = this.noiseTexture.createView()

    this.stepBindGroups = []
    this.presentBindGroups = []
    for (let field = 0; field < 3; field++) {
      const current = this.uViews[field]
      const previous = this.uViews[(field + 2) % 3]
      const output = this.uViews[(field + 1) % 3]
      for (let intensity = 0; intensity < 2; intensity++) {
        const intensityCurrent = this.iViews[intensity]
        const intensityOutput = this.iViews[1 - intensity]
        this.stepBindGroups.push(
          device.createBindGroup({
            label: `step-${field}-${intensity}`,
            layout: this.stepBgl,
            entries: [
              { binding: 0, resource: current },
              { binding: 1, resource: previous },
              { binding: 2, resource: intensityCurrent },
              { binding: 3, resource: idView },
              { binding: 4, resource: noiseView },
              { binding: 5, resource: this.noiseSampler },
              {
                binding: 6,
                resource: { buffer: this.stepUniformBuffer, offset: 0, size: STEP_UBO_BYTES },
              },
              { binding: 7, resource: { buffer: this.materialBuffer } },
              { binding: 8, resource: { buffer: this.sourceBuffer } },
              { binding: 9, resource: output },
              { binding: 10, resource: intensityOutput },
            ],
          }),
        )
        this.presentBindGroups.push(
          device.createBindGroup({
            label: `present-${field}-${intensity}`,
            layout: this.presentBgl,
            entries: [
              { binding: 0, resource: current },
              { binding: 1, resource: intensityCurrent },
              { binding: 2, resource: idView },
              { binding: 3, resource: { buffer: this.viewUniformBuffer } },
              { binding: 4, resource: { buffer: this.materialBuffer } },
            ],
          }),
        )
      }
    }

    this.resetBindGroups = [...this.uViews, ...this.iViews].map((view, index) =>
      device.createBindGroup({
        label: `reset-bind-${index}`,
        layout: this.resetBgl,
        entries: [{ binding: 0, resource: view }],
      }),
    )

    this.probes?.rebuildBindGroups(this.uViews, this.iViews)
  }

  private writeStaticState(): void {
    this.applyMaterialLut()
    this.setSources(this.sources)
    this.setProbes(this.probeSet)
    this.writeViewUniforms()
  }

  private resetFields(): void {
    if (!this.device || this.resetBindGroups.length === 0) {
      return
    }
    const encoder = this.device.createCommandEncoder({ label: 'reset-encoder' })
    const pass = encoder.beginComputePass({ label: 'reset-pass' })
    pass.setPipeline(this.resetPipeline)
    for (const bindGroup of this.resetBindGroups) {
      pass.setBindGroup(0, bindGroup)
      pass.dispatchWorkgroups(this.workgroupsX, this.workgroupsY)
    }
    pass.end()
    this.device.queue.submit([encoder.finish()])
  }

  // ------------------------------------------------------------------ uniforms

  private applyMaterialLut(): void {
    writeMaterialLut(this.materialData, this.materialList)
    if (this.materialBuffer) {
      this.device.queue.writeBuffer(this.materialBuffer, 0, this.materialData)
    }
    this.needsPresent = true
  }

  private writeViewUniforms(): void {
    if (!this.viewUniformBuffer) {
      return
    }
    writeViewUniforms(this.viewUniformData, this.viewUniformU32, {
      gridWidth: this.gridWidth,
      gridHeight: this.gridHeight,
      canvasWidth: this.canvasWidth,
      canvasHeight: this.canvasHeight,
      view: this.view,
    })
    this.device.queue.writeBuffer(this.viewUniformBuffer, 0, this.viewUniformData)
  }

  // ---------------------------------------------------------------- public API

  setResolution(preset: ResolutionPreset): void {
    if (this.disposed || !(preset in RESOLUTIONS)) {
      return
    }
    if (!this.ready) {
      this.resolution = preset
      return
    }
    this.resolution = preset
    this.createResolutionResources()
  }

  setMaterials(materials: Material[]): void {
    this.materialList = materials.map((material) => ({ ...material }))
    this.applyMaterialLut()
  }

  updateMaterial(id: number, patch: Partial<Material>): void {
    const index = this.materialList.findIndex((material) => material.id === id)
    if (index < 0) {
      return
    }
    const updated = { ...this.materialList[index], ...patch, id }
    this.materialList = this.materialList.map((material, item) =>
      item === index ? updated : material,
    )
    this.applyMaterialLut()
  }

  setShapes(shapes: Shape[]): void {
    this.shapes = shapes
    this.baker?.setShapes(shapes, dxUm(this.resolution))
    this.bakeDirty = true
    this.needsPresent = true
  }

  setSources(sources: Source[]): void {
    this.sources = sources
    this.sourceCount = writeSources(this.sourceData, sources)
    if (this.sourceBuffer) {
      this.device.queue.writeBuffer(this.sourceBuffer, 0, this.sourceData)
    }
  }

  setParams(params: Partial<SimParams>): void {
    this.params = { ...this.params, ...params }
  }

  setView(view: Partial<ViewParams>): void {
    this.view = { ...this.view, ...view }
    this.writeViewUniforms()
    this.needsPresent = true
  }

  setProbes(probes: ProbeSet): void {
    this.probeSet = probes
    this.probes?.setProbes(probes)
  }

  play(): void {
    this.playing = true
    this.lastFrameTime = performance.now()
  }

  pause(): void {
    this.playing = false
    this.accumulator = 0
  }

  reset(): void {
    if (!this.ready) {
      return
    }
    this.timeRef = 0
    this.accumulator = 0
    this.stepState = 0
    this.intensityState = 0
    this.resetFields()
    this.needsPresent = true
  }

  step(count = 1): void {
    if (!this.ready) {
      return
    }
    const steps = clamp(Math.floor(count) || 1, 1, MAX_STEPS_PER_FRAME)
    this.renderFrame(steps, 0)
  }

  onStats(callback: (stats: Stats) => void): () => void {
    this.statsListeners.add(callback)
    callback(this.stats.snapshot(this.resolution, this.gridWidth, this.gridHeight))
    return () => {
      this.statsListeners.delete(callback)
    }
  }

  onProbes(callback: (readback: ProbeReadback) => void): () => void {
    this.probeListeners.add(callback)
    return () => {
      this.probeListeners.delete(callback)
    }
  }

  resize(): void {
    if (!this.device) {
      return
    }
    const dpr = Math.min(typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, MAX_DPR)
    const width = Math.max(1, Math.round((this.canvas.clientWidth || 1) * dpr))
    const height = Math.max(1, Math.round((this.canvas.clientHeight || 1) * dpr))
    if (this.canvas.width !== width) {
      this.canvas.width = width
    }
    if (this.canvas.height !== height) {
      this.canvas.height = height
    }
    if (width === this.canvasWidth && height === this.canvasHeight) {
      return
    }
    this.canvasWidth = width
    this.canvasHeight = height
    this.writeViewUniforms()
    this.needsPresent = true
  }

  dispose(): void {
    if (this.disposed) {
      return
    }
    this.disposed = true
    this.ready = false
    cancelAnimationFrame(this.raf)
    this.statsListeners.clear()
    this.probeListeners.clear()
    this.destroyGpuResources()
    try {
      this.contextInfo?.context.unconfigure()
    } catch {
      // The context may already be gone with a lost device.
    }
    this.device?.destroy()
  }

  // -------------------------------------------------------------------- frame

  private readonly loop = (timestamp: number): void => {
    if (this.disposed) {
      return
    }
    this.raf = requestAnimationFrame(this.loop)
    if (!this.ready) {
      this.lastFrameTime = timestamp
      return
    }

    const delta = this.lastFrameTime
      ? Math.min(Math.max(timestamp - this.lastFrameTime, 0.01), 250)
      : 16.7
    this.lastFrameTime = timestamp
    this.frameMsEma = this.frameMsEma * 0.9 + delta * 0.1
    this.stats.beginFrame(delta)

    let steps = 0
    if (this.playing) {
      const target = Math.max(this.params.speed, 0) * STEPS_PER_REFERENCE_PERIOD
      this.accumulator += (delta / 1000) * target
      const cap = Math.max(
        1,
        Math.min(
          MAX_STEPS_PER_FRAME,
          Math.floor((MAX_STEPS_PER_FRAME * ADAPTIVE_FRAME_MS) / Math.max(this.frameMsEma, 1)),
        ),
      )
      steps = Math.min(Math.floor(this.accumulator), cap)
      if (steps > 0) {
        this.accumulator = Math.max(0, this.accumulator - steps)
      }
      this.accumulator = Math.min(this.accumulator, 1)
    }

    if (
      (steps > 0 || this.bakeDirty || this.needsPresent) &&
      document.visibilityState !== 'hidden'
    ) {
      this.renderFrame(steps, delta)
    }

    if (!this.playing) {
      this.stats.recordSteps(0, 0)
    }

    const now = performance.now()
    if (now - this.lastStatsAt >= STATS_INTERVAL_MS) {
      this.lastStatsAt = now
      this.emitStats()
    }
  }

  private renderFrame(steps: number, frameDeltaMs: number): void {
    if (!this.device || !this.ready) {
      return
    }
    const device = this.device
    const encoder = device.createCommandEncoder({ label: 'frame-encoder' })

    let bakeMs = 0
    if (this.bakeDirty) {
      const started = performance.now()
      this.baker?.bake(encoder)
      bakeMs = performance.now() - started
      this.bakeDirty = false
    }

    const simStarted = performance.now()
    if (steps > 0) {
      const baseTime = this.timeRef
      for (let index = 0; index < steps; index++) {
        writeStepUniforms(this.stepUniformData, this.stepUniformU32, index, {
          gridWidth: this.gridWidth,
          gridHeight: this.gridHeight,
          preset: this.resolution,
          timeRef: baseTime + index * STEP_PER_REFERENCE,
          params: this.params,
          sourceCount: this.sourceCount,
        })
      }
      this.timeRef = baseTime + steps * STEP_PER_REFERENCE
      device.queue.writeBuffer(
        this.stepUniformBuffer,
        0,
        this.stepUniformData,
        0,
        steps * (STEP_SLOT_BYTES / 4),
      )

      const pass = encoder.beginComputePass({ label: 'step-pass' })
      pass.setPipeline(this.stepPipeline)
      for (let index = 0; index < steps; index++) {
        const bindGroup = this.stepBindGroups[this.stepState * 2 + this.intensityState]
        if (!bindGroup) {
          break
        }
        pass.setBindGroup(0, bindGroup, [index * STEP_SLOT_BYTES])
        pass.dispatchWorkgroups(this.workgroupsX, this.workgroupsY)
        this.stepState = (this.stepState + 1) % 3
        this.intensityState = 1 - this.intensityState
      }
      pass.end()
    }
    const simMs = performance.now() - simStarted

    this.writeViewUniforms()
    const swapChainTexture = this.contextInfo?.context.getCurrentTexture()
    if (swapChainTexture) {
      const pass = encoder.beginRenderPass({
        label: 'present-pass',
        colorAttachments: [
          {
            view: swapChainTexture.createView(),
            loadOp: 'clear',
            storeOp: 'store',
            clearValue: { r: 0, g: 0, b: 0, a: 0 },
          },
        ],
      })
      pass.setPipeline(this.presentPipeline)
      pass.setBindGroup(
        0,
        this.presentBindGroups[this.stepState * 2 + this.intensityState],
      )
      pass.draw(3)
      pass.end()
    }

    this.frameIndex += 1
    if (this.probes && this.frameIndex % PROBE_INTERVAL_FRAMES === 0) {
      this.probes.encode(encoder, this.stepState, this.intensityState)
    }

    device.queue.submit([encoder.finish()])
    this.probes?.poll((readback) => {
      for (const listener of this.probeListeners) {
        listener(readback)
      }
    })

    this.stats.recordSim(simMs)
    this.stats.recordBake(bakeMs)
    this.stats.recordSteps(
      steps,
      frameDeltaMs > 0
        ? steps / (frameDeltaMs / 1000) / STEPS_PER_REFERENCE_PERIOD
        : 0,
    )
    this.needsPresent = false
  }

  private emitStats(): void {
    const snapshot = this.stats.snapshot(this.resolution, this.gridWidth, this.gridHeight)
    for (const listener of this.statsListeners) {
      listener(snapshot)
    }
  }

  // ------------------------------------------------------------------- device

  private reportShaderError(message: string): void {
    this.onError?.(new EngineError('init', message))
  }

  private handleDeviceLost(info: GPUDeviceLostInfo): void {
    if (this.disposed) {
      return
    }
    console.warn('[LightBox] WebGPU device lost:', info.reason, info.message)
    if (this.recreated) {
      this.ready = false
      this.onError?.(new EngineError('lost', info.message || 'The GPU device was lost.'))
      return
    }
    this.recreated = true
    void this.recreateDevice()
  }

  private async recreateDevice(): Promise<void> {
    this.ready = false
    try {
      this.destroyGpuResources()
      this.contextInfo = await createDeviceContext(this.canvas)
      this.device = this.contextInfo.device
      this.format = this.contextInfo.format
      this.installDeviceHandlers()
      this.createStaticResources()
      this.createPipelines()
      this.createResolutionResources()
      this.writeStaticState()
      this.resize()
      this.lastFrameTime = performance.now()
      this.needsPresent = true
      this.ready = true
    } catch (error) {
      this.ready = false
      const engineError =
        error instanceof EngineError
          ? error
          : new EngineError('lost', `Failed to recreate the GPU device: ${String(error)}`)
      this.onError?.(engineError)
    }
  }

  private destroyGpuResources(): void {
    for (const texture of this.uTextures) {
      texture.destroy()
    }
    for (const texture of this.iTextures) {
      texture.destroy()
    }
    this.uTextures.length = 0
    this.iTextures.length = 0
    this.uViews = []
    this.iViews = []
    this.stepBindGroups = []
    this.presentBindGroups = []
    this.resetBindGroups = []

    this.baker?.destroy()
    this.baker = null
    this.probes?.destroy()
    this.probes = null

    this.noiseTexture?.destroy()
    this.stepUniformBuffer?.destroy()
    this.viewUniformBuffer?.destroy()
    this.materialBuffer?.destroy()
    this.sourceBuffer?.destroy()
  }
}

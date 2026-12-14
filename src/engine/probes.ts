import {
  DOMAIN_HEIGHT_UM,
  DOMAIN_WIDTH_UM,
  PROBE_LINE_SAMPLES,
  PROBE_POINT_COUNT,
} from './config'
import { createShaderModule } from './device'
import { GPUBufferUsage, GPUMapMode, GPUShaderStage } from './gpu'
import {
  PROBE_CONFIG_BYTES,
  PROBE_OUTPUT_BYTES,
  PROBE_UBO_BYTES,
  writeProbeConfig,
} from './params'
import probeShader from './shaders/probe.wgsl?raw'
import type { ProbeReadback, ProbeSet } from './types'

const STAGING_COUNT = 3

interface StagingSlot {
  buffer: GPUBuffer
  busy: boolean
  pending: boolean
}

interface PendingRead {
  slot: number
  pointCount: number
  lineCount: number
}

export class ProbeRunner {
  private readonly device: GPUDevice
  private readonly pipeline: GPUComputePipeline
  private readonly bindGroupLayout: GPUBindGroupLayout
  private readonly configBuffer: GPUBuffer
  private readonly uniformBuffer: GPUBuffer
  private readonly outputBuffer: GPUBuffer
  private readonly configData = new Float32Array(PROBE_CONFIG_BYTES / 4)
  private readonly configU32 = new Uint32Array(this.configData.buffer)
  private readonly staging: StagingSlot[] = []
  private readonly pendingReads: PendingRead[] = []
  private bindGroups: GPUBindGroup[] = []
  private active = false
  private pointCount = 0
  private lineCount = 0

  constructor(device: GPUDevice, onShaderError?: (message: string) => void) {
    this.device = device
    const module = createShaderModule(device, probeShader, 'probe.wgsl', onShaderError)

    this.bindGroupLayout = device.createBindGroupLayout({
      label: 'probe-layout',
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
          buffer: { type: 'uniform', minBindingSize: PROBE_UBO_BYTES },
        },
        {
          binding: 3,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage', minBindingSize: PROBE_CONFIG_BYTES },
        },
        {
          binding: 4,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'storage', minBindingSize: PROBE_OUTPUT_BYTES },
        },
      ],
    })

    this.pipeline = device.createComputePipeline({
      label: 'probe-pipeline',
      layout: device.createPipelineLayout({ bindGroupLayouts: [this.bindGroupLayout] }),
      compute: { module, entryPoint: 'main' },
    })

    this.configBuffer = device.createBuffer({
      label: 'probe-config',
      size: PROBE_CONFIG_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    })
    this.uniformBuffer = device.createBuffer({
      label: 'probe-uniforms',
      size: PROBE_UBO_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
    this.outputBuffer = device.createBuffer({
      label: 'probe-output',
      size: PROBE_OUTPUT_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    })

    this.setGrid(1, 1)
    for (let i = 0; i < STAGING_COUNT; i++) {
      this.staging.push({
        buffer: device.createBuffer({
          label: `probe-staging-${i}`,
          size: PROBE_OUTPUT_BYTES,
          usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
        }),
        busy: false,
        pending: false,
      })
    }
  }

  setProbes(probes: ProbeSet): void {
    const counts = writeProbeConfig(this.configData, this.configU32, probes)
    this.pointCount = counts.pointCount
    this.lineCount = counts.lineCount
    this.active = counts.pointCount > 0 || counts.lineCount > 0
    this.device.queue.writeBuffer(this.configBuffer, 0, this.configData)
  }

  setGrid(width: number, height: number): void {
    this.device.queue.writeBuffer(
      this.uniformBuffer,
      0,
      new Float32Array([DOMAIN_WIDTH_UM, DOMAIN_HEIGHT_UM, width, height]),
    )
  }

  rebuildBindGroups(uViews: GPUTextureView[], iViews: GPUTextureView[]): void {
    this.bindGroups = []
    for (let field = 0; field < uViews.length; field++) {
      for (let intensity = 0; intensity < iViews.length; intensity++) {
        this.bindGroups.push(
          this.device.createBindGroup({
            label: `probe-bind-${field}-${intensity}`,
            layout: this.bindGroupLayout,
            entries: [
              { binding: 0, resource: uViews[field] },
              { binding: 1, resource: iViews[intensity] },
              { binding: 2, resource: { buffer: this.uniformBuffer } },
              { binding: 3, resource: { buffer: this.configBuffer } },
              { binding: 4, resource: { buffer: this.outputBuffer } },
            ],
          }),
        )
      }
    }
  }

  encode(encoder: GPUCommandEncoder, field: number, intensity: number): void {
    if (!this.active) {
      return
    }
    const bindGroup = this.bindGroups[field * 2 + intensity]
    const slot = this.staging.findIndex((item) => !item.busy && !item.pending)
    if (!bindGroup || slot < 0) {
      return
    }

    const pass = encoder.beginComputePass({ label: 'probe-pass' })
    pass.setPipeline(this.pipeline)
    pass.setBindGroup(0, bindGroup)
    pass.dispatchWorkgroups(1)
    pass.end()

    encoder.copyBufferToBuffer(
      this.outputBuffer,
      0,
      this.staging[slot].buffer,
      0,
      PROBE_OUTPUT_BYTES,
    )
    this.staging[slot].pending = true
    this.pendingReads.push({
      slot,
      pointCount: this.pointCount,
      lineCount: this.lineCount,
    })
  }

  poll(onRead: (readback: ProbeReadback) => void): void {
    for (const request of this.pendingReads) {
      const slot = this.staging[request.slot]
      if (!slot) {
        continue
      }
      slot.pending = false
      slot.busy = true
      slot.buffer
        .mapAsync(GPUMapMode.READ)
        .then(() => {
          const source = new Float32Array(slot.buffer.getMappedRange())
          const points = source.slice(0, PROBE_POINT_COUNT * 2)
          const lines: Float32Array[] = []
          for (let line = 0; line < request.lineCount; line++) {
            const base = PROBE_POINT_COUNT * 2 + line * PROBE_LINE_SAMPLES * 2
            lines.push(source.slice(base, base + PROBE_LINE_SAMPLES * 2))
          }
          slot.buffer.unmap()
          slot.busy = false
          onRead({
            points,
            lines,
            pointCount: request.pointCount,
            lineCount: request.lineCount,
            timestamp: performance.now(),
          })
        })
        .catch(() => {
          slot.busy = false
        })
    }
    this.pendingReads.length = 0
  }

  destroy(): void {
    for (const slot of this.staging) {
      slot.buffer.destroy()
    }
    this.staging.length = 0
    this.configBuffer.destroy()
    this.uniformBuffer.destroy()
    this.outputBuffer.destroy()
    this.bindGroups = []
    this.pendingReads.length = 0
  }
}

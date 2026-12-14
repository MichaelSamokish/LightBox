import { BAKE_UBO_BYTES } from './params'
import { DOMAIN_HEIGHT_UM, DOMAIN_WIDTH_UM } from './config'
import { createShaderModule } from './device'
import { buildBakeGeometry, type ShapeRange } from './geometry'
import { GPUBufferUsage, GPUShaderStage, GPUTextureUsage } from './gpu'
import bakeShader from './shaders/bake.wgsl?raw'
import type { Shape } from './types'

export class Baker {
  private readonly device: GPUDevice
  private readonly pipeline: GPURenderPipeline
  private readonly uniformBuffer: GPUBuffer
  private readonly bindGroup: GPUBindGroup

  private idTexture: GPUTexture | null = null
  private idView: GPUTextureView | null = null
  private vertexBuffer: GPUBuffer | null = null
  private ranges: ShapeRange[] = []

  constructor(device: GPUDevice, onShaderError?: (message: string) => void) {
    this.device = device
    const module = createShaderModule(device, bakeShader, 'bake.wgsl', onShaderError)

    const bindGroupLayout = device.createBindGroupLayout({
      label: 'bake-layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX,
          buffer: { type: 'uniform', minBindingSize: BAKE_UBO_BYTES },
        },
      ],
    })

    this.pipeline = device.createRenderPipeline({
      label: 'bake-pipeline',
      layout: device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] }),
      vertex: {
        module,
        entryPoint: 'vertexMain',
        buffers: [
          {
            arrayStride: 12,
            stepMode: 'vertex',
            attributes: [
              { shaderLocation: 0, offset: 0, format: 'float32x2' },
              { shaderLocation: 1, offset: 8, format: 'uint32' },
            ],
          },
        ],
      },
      fragment: {
        module,
        entryPoint: 'fragmentMain',
        targets: [{ format: 'r8uint' }],
      },
      primitive: { topology: 'triangle-list', cullMode: 'none' },
    })

    this.uniformBuffer = device.createBuffer({
      label: 'bake-uniforms',
      size: BAKE_UBO_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
    device.queue.writeBuffer(
      this.uniformBuffer,
      0,
      new Float32Array([DOMAIN_WIDTH_UM, DOMAIN_HEIGHT_UM, 0, 0]),
    )

    this.bindGroup = device.createBindGroup({
      label: 'bake-bind-group',
      layout: bindGroupLayout,
      entries: [{ binding: 0, resource: { buffer: this.uniformBuffer } }],
    })
  }

  get targetView(): GPUTextureView | null {
    return this.idView
  }

  setTarget(width: number, height: number): void {
    this.idTexture?.destroy()
    this.idTexture = this.device.createTexture({
      label: 'material-id-map',
      size: { width, height, depthOrArrayLayers: 1 },
      format: 'r8uint',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    })
    this.idView = this.idTexture.createView()
  }

  setShapes(shapes: Shape[], dx: number): void {
    const geometry = buildBakeGeometry(shapes, dx)
    this.ranges = geometry.ranges
    const bytes = geometry.vertices.byteLength
    if (bytes === 0) {
      return
    }

    if (!this.vertexBuffer || this.vertexBuffer.size < bytes) {
      this.vertexBuffer?.destroy()
      const capacity = Math.max(4096, 2 ** Math.ceil(Math.log2(bytes)))
      this.vertexBuffer = this.device.createBuffer({
        label: 'bake-vertices',
        size: capacity,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
      })
    }
    this.device.queue.writeBuffer(this.vertexBuffer, 0, geometry.vertices)
  }

  bake(encoder: GPUCommandEncoder): void {
    if (!this.idView) {
      return
    }
    const pass = encoder.beginRenderPass({
      label: 'bake-pass',
      colorAttachments: [
        {
          view: this.idView,
          loadOp: 'clear',
          storeOp: 'store',
          clearValue: { r: 0, g: 0, b: 0, a: 0 },
        },
      ],
    })
    pass.setPipeline(this.pipeline)
    pass.setBindGroup(0, this.bindGroup)
    if (this.vertexBuffer && this.ranges.length > 0) {
      pass.setVertexBuffer(0, this.vertexBuffer)
      for (const range of this.ranges) {
        pass.draw(range.count, 1, range.start, 0)
      }
    }
    pass.end()
  }

  destroy(): void {
    this.idTexture?.destroy()
    this.vertexBuffer?.destroy()
    this.uniformBuffer.destroy()
    this.idTexture = null
    this.idView = null
    this.vertexBuffer = null
    this.ranges = []
  }
}

import { EngineError } from './types'

export interface DeviceContext {
  device: GPUDevice
  context: GPUCanvasContext
  format: GPUTextureFormat
  adapter: GPUAdapter
}

export async function createDeviceContext(canvas: HTMLCanvasElement): Promise<DeviceContext> {
  if (typeof navigator === 'undefined' || !navigator.gpu) {
    throw new EngineError('unsupported', 'WebGPU is not available in this browser.')
  }

  let adapter: GPUAdapter | null = null
  try {
    adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
  } catch (error) {
    throw new EngineError('init', `Failed to request a GPU adapter: ${String(error)}`)
  }
  if (!adapter) {
    throw new EngineError('unsupported', 'No WebGPU adapter is available.')
  }

  let device: GPUDevice
  try {
    device = await adapter.requestDevice()
  } catch (error) {
    throw new EngineError('init', `Failed to create a GPU device: ${String(error)}`)
  }

  const context = canvas.getContext('webgpu') as GPUCanvasContext | null
  if (!context) {
    device.destroy()
    throw new EngineError('init', 'Could not obtain a WebGPU canvas context.')
  }

  const format = navigator.gpu.getPreferredCanvasFormat()
  try {
    context.configure({ device, format, alphaMode: 'premultiplied' })
  } catch (error) {
    device.destroy()
    throw new EngineError('init', `Could not configure the WebGPU canvas: ${String(error)}`)
  }

  return { device, context, format, adapter }
}

/**
 * Creates a shader module and reports WGSL compilation errors to the console.
 */
export function createShaderModule(
  device: GPUDevice,
  code: string,
  label: string,
  onError?: (message: string) => void,
): GPUShaderModule {
  const module = device.createShaderModule({ code, label })
  void module.getCompilationInfo().then((info) => {
    const errors = info.messages.filter((message) => message.type === 'error')
    if (errors.length === 0) {
      return
    }
    const text = errors
      .map((message) => `${label} ${message.lineNum}:${message.linePos} ${message.message}`)
      .join('\n')
    console.error(`[LightBox] WGSL compilation failed:\n${text}`)
    onError?.(text)
  })
  return module
}

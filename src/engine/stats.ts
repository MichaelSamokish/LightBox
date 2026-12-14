import type { ResolutionPreset, Stats } from './types'

export class StatsCollector {
  private fps = 0
  private frameMs = 0
  private simMs = 0
  private bakeMs = 0
  private steps = 0
  private speedFactor = 0

  beginFrame(frameMs: number): void {
    this.frameMs = this.frameMs === 0 ? frameMs : this.frameMs * 0.85 + frameMs * 0.15
    const instant = frameMs > 0 ? 1000 / frameMs : 0
    this.fps = this.fps === 0 ? instant : this.fps * 0.85 + instant * 0.15
  }

  recordSteps(steps: number, speedFactor: number): void {
    this.steps = steps
    this.speedFactor = speedFactor
  }

  recordSim(ms: number): void {
    this.simMs = this.simMs === 0 ? ms : this.simMs * 0.7 + ms * 0.3
  }

  recordBake(ms: number): void {
    if (ms <= 0) {
      this.bakeMs = 0
      return
    }
    this.bakeMs = this.bakeMs === 0 ? ms : this.bakeMs * 0.7 + ms * 0.3
  }

  snapshot(resolution: ResolutionPreset, width: number, height: number): Stats {
    return {
      fps: this.fps,
      frameMs: this.frameMs,
      simMs: this.simMs,
      bakeMs: this.bakeMs,
      steps: this.steps,
      speedFactor: this.speedFactor,
      resolution,
      width,
      height,
    }
  }
}

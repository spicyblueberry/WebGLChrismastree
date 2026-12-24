/**
 * 极简 WebAudio 音效：开机的一记“能量浪涌”和抓取照片的轻响。
 * 全部由振荡器现场合成，不需要任何音频文件。
 */
class Chime {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  enabled = true

  private ensure() {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!Ctor) return null
      this.ctx = new Ctor()
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.18
      this.master.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    return this.ctx
  }

  setEnabled(value: boolean) {
    this.enabled = value
    if (this.master) this.master.gain.value = value ? 0.18 : 0
  }

  private tone(freq: number, start: number, duration: number, peak: number, type: OscillatorType = 'sine') {
    const ctx = this.ctx
    if (!ctx || !this.master) return
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, start)
    gain.gain.setValueAtTime(0, start)
    gain.gain.linearRampToValueAtTime(peak, start + 0.06)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    osc.connect(gain)
    gain.connect(this.master)
    osc.start(start)
    osc.stop(start + duration + 0.05)
  }

  ignite() {
    if (!this.enabled) return
    const ctx = this.ensure()
    if (!ctx) return
    const t = ctx.currentTime + 0.02
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25]
    notes.forEach((f, i) => this.tone(f, t + i * 0.09, 2.6 - i * 0.15, 0.14, 'sine'))
    this.tone(1046.5, t + 0.5, 1.8, 0.06, 'triangle')
    this.tone(130.81, t, 2.2, 0.1, 'sine')
  }

  pinch() {
    if (!this.enabled) return
    const ctx = this.ensure()
    if (!ctx) return
    const t = ctx.currentTime + 0.01
    this.tone(880, t, 0.32, 0.07, 'sine')
    this.tone(1320, t + 0.02, 0.26, 0.04, 'triangle')
  }

  explode() {
    if (!this.enabled) return
    const ctx = this.ensure()
    if (!ctx) return
    const t = ctx.currentTime + 0.01
    this.tone(196, t, 1.6, 0.1, 'sine')
    this.tone(293.66, t + 0.08, 1.4, 0.07, 'sine')
    this.tone(587.33, t + 0.16, 1.2, 0.05, 'triangle')
  }
}

export const chime = new Chime()

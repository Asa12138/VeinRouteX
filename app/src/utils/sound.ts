import { voice } from './voice';

/**
 * Lightweight Web Audio synthesizer for VeinRouteX SFX:
 * order ding, keypad tap, payment chime, heartbeat lub-dub, station chime, arrival fanfare.
 * Synthesized locally, with a shared gain control for narration.
 */

class SoundEngine {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private active = true;
  constructor() {
    voice.onSpeaking = playing => {
      if (this.bus && this.ctx && this.active) {
        this.bus.gain.setTargetAtTime(playing ? 0.23 : 1, this.ctx.currentTime, 0.02);
      }
    };
  }

  set enabled(value: boolean) {
    this.active = value;
    if (this.bus && this.ctx) this.bus.gain.setTargetAtTime(value ? 1 : 0, this.ctx.currentTime, 0.01);
  }

  private ensureContext(): AudioContext | null {
    if (!this.active || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        const ctx = new AC();
        const bus = ctx.createGain();
        bus.connect(ctx.destination);
        this.ctx = ctx;
        this.bus = bus;
      } catch {
        // A WebView may expose AudioContext but refuse output. Never block dispatch.
        this.active = false;
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.08, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.bus!);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public tap() {
    this.tone(680, 0.055, 'triangle', 0.05);
  }

  public orderPlaced() {
    this.tone(523.25, 0.14, 'sine', 0.08, 0);
    this.tone(659.25, 0.16, 'sine', 0.08, 0.09);
    this.tone(783.99, 0.22, 'sine', 0.09, 0.18);
  }

  public paySuccess() {
    this.tone(587.33, 0.12, 'triangle', 0.09, 0);
    this.tone(880, 0.25, 'sine', 0.1, 0.1);
  }

  public driverAccepted() {
    this.tone(440, 0.12, 'sine', 0.07, 0);
    this.tone(554.37, 0.14, 'sine', 0.08, 0.12);
    this.tone(659.25, 0.22, 'sine', 0.09, 0.24);
  }

  public stationDing() {
    this.tone(740, 0.1, 'sine', 0.055, 0);
    this.tone(987.77, 0.16, 'sine', 0.05, 0.07);
  }

  public heartbeat() {
    this.tone(72, 0.11, 'sine', 0.11, 0);
    this.tone(56, 0.14, 'sine', 0.08, 0.17);
  }

  public arrive() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this.tone(f, 0.28, 'sine', 0.08, i * 0.085));
  }
}

export const sfx = new SoundEngine();

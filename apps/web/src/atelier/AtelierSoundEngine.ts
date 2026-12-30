import type { AtelierSoundKind, UniverseId } from './types';

/**
 * AtelierSoundEngine: 四大平行宇宙专属离线程序化物理拟音声景
 * 零外部音频文件，纯 Web Audio API 实时物理合成；默认静音，待用户点击解锁。
 */
export class AtelierSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientOscs: OscillatorNode[] = [];
  private enabled = false;
  private activeUniverse: UniverseId = 'prism-noir';
  private lastDetentAt = 0;
  private lastRippleAt = 0;

  isEnabled(): boolean {
    return this.enabled;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  toggle(universe: UniverseId): boolean {
    this.activeUniverse = universe;
    if (!this.enabled) {
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain) return false;
      this.enabled = true;
      const now = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(
        Math.max(0.0001, this.masterGain.gain.value),
        now
      );
      this.masterGain.gain.exponentialRampToValueAtTime(0.32, now + 0.45);
      this.startAmbientBed(universe);
      this.play('switch-universe', 0.7);
      return true;
    }

    this.enabled = false;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.14);
    }
    this.stopAmbientBed();
    return false;
  }

  setUniverse(universe: UniverseId): void {
    this.activeUniverse = universe;
    if (!this.enabled) return;
    this.startAmbientBed(universe);
    this.play('switch-universe', 0.65);
  }

  private stopAmbientBed(): void {
    const ctx = this.ctx;
    const oldOscs = this.ambientOscs;
    const oldGain = this.ambientGain;
    this.ambientOscs = [];
    this.ambientGain = null;
    if (ctx && oldGain) {
      const now = ctx.currentTime;
      oldGain.gain.cancelScheduledValues(now);
      oldGain.gain.setTargetAtTime(0.0001, now, 0.18);
      window.setTimeout(() => {
        oldOscs.forEach((o) => {
          try {
            o.stop();
            o.disconnect();
          } catch {
            // ignore
          }
        });
        try {
          oldGain.disconnect();
        } catch {
          // ignore
        }
      }, 650);
    }
  }

  private startAmbientBed(universe: UniverseId): void {
    this.stopAmbientBed();
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.enabled) return;

    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value =
      universe === 'atelier-ivory'
        ? 520
        : universe === 'prism-noir'
          ? 340
          : universe === 'leica-mechanica'
            ? 240
            : 290;

    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.065, now + 1.1);
    filter.connect(gain);
    gain.connect(this.masterGain);

    const chordMap: Record<UniverseId, number[]> = {
      'prism-noir': [110, 164.81, 246.94],
      'atelier-ivory': [146.83, 220, 329.63],
      'leica-mechanica': [98, 146.83],
      'kinetic-press': [82.41, 123.47, 196],
    };

    const oscs: OscillatorNode[] = [];
    for (const freq of chordMap[universe]) {
      const osc = ctx.createOscillator();
      osc.type = universe === 'kinetic-press' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.connect(filter);
      osc.start(now);
      oscs.push(osc);
    }
    this.ambientGain = gain;
    this.ambientOscs = oscs;
  }

  play(kind: AtelierSoundKind, intensity = 0.7): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const level = Math.max(0.15, Math.min(1, intensity));

    if (kind === 'leica-detent') {
      if (performance.now() - this.lastDetentAt < 38) return;
      this.lastDetentAt = performance.now();
      // 精密金属棘轮极短咔哒脉冲
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2900 + level * 900, now);
      bp.Q.value = 6.5;

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1650, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.018);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.32 * level, now + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);

      osc.connect(bp);
      bp.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.03);
      return;
    }

    if (kind === 'leica-shutter') {
      // 双段机械焦平面帘幕快门：前帘干脆清响 + 46ms 后帘回弹
      const triggerCurtain = (delay: number, freq: number, amp: number) => {
        const bufferSize = Math.floor(ctx.sampleRate * 0.028);
        const buf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.22));
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(freq, now + delay);
        bp.Q.value = 2.6;
        const g = ctx.createGain();
        g.gain.setValueAtTime(amp * level, now + delay);
        g.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.028);
        src.connect(bp);
        bp.connect(g);
        g.connect(this.masterGain!);
        src.start(now + delay);
      };
      triggerCurtain(0, 2200, 0.55);
      triggerCurtain(0.046, 1380, 0.42);
      return;
    }

    if (kind === 'prism-shimmer' || kind === 'ivory-chime' || kind === 'switch-universe') {
      const notes =
        kind === 'prism-shimmer'
          ? [587.33, 880, 1318.5]
          : kind === 'ivory-chime'
            ? [523.25, 783.99]
            : [392, 587.33];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.045);
        g.gain.setValueAtTime(0.0001, now + idx * 0.045);
        g.gain.linearRampToValueAtTime(0.11 * level, now + idx * 0.045 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + 0.55);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(now + idx * 0.045);
        osc.stop(now + idx * 0.045 + 0.6);
      });
      return;
    }

    if (kind === 'ivory-ripple' || kind === 'press-liquid') {
      if (performance.now() - this.lastRippleAt < 95) return;
      this.lastRippleAt = performance.now();
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const base = kind === 'ivory-ripple' ? 420 : 210;
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.48, now + 0.14);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.08 * level, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.24);
      return;
    }

    if (kind === 'prism-whoosh' || kind === 'press-burn') {
      const dur = kind === 'press-burn' ? 0.38 : 0.28;
      const len = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.sin((i / len) * Math.PI);
        ch[i] = (Math.random() * 2 - 1) * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const lp = ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.setValueAtTime(kind === 'press-burn' ? 680 : 420, now);
      lp.frequency.exponentialRampToValueAtTime(
        kind === 'press-burn' ? 1480 : 980,
        now + dur
      );
      lp.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16 * level, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      src.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      src.start(now);
    }
  }

  dispose(): void {
    this.stopAmbientBed();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

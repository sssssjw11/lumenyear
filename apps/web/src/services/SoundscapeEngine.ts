/**
 * 极简 Web Audio 物理触感与氛围音景引擎（100% 离线合成、零外部音频资源）
 * 默认静音，开启后提供：五声音阶柔和环境垫音 + 机械快门 + 速度敏感玻璃碰撞 + 落戳闷响 + 黑胶落针
 */
const PENTATONIC = [220, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25];

class SoundscapeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private padOscs: OscillatorNode[] = [];
  private noiseBuffer: AudioBuffer | null = null;
  private enabled = false;
  private lastClinkAt = 0;
  private lastDetentAt = 0;
  private lastScratchAt = 0;
  private lastClockAt = 0;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public toggle(): boolean {
    if (this.enabled) {
      this.mute();
      return false;
    }
    this.unmute();
    return true;
  }

  private ensureNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (this.noiseBuffer) return this.noiseBuffer;
    const len = Math.floor(this.ctx.sampleRate * 0.16);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
    }
    this.noiseBuffer = buf;
    return buf;
  }

  public unmute() {
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.0001;
        this.masterGain.connect(this.ctx.destination);

        // 柔和低通滤波 + 三声部环境垫音
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 480;
        filter.connect(this.masterGain);

        const freqs = [110, 164.81, 220];
        this.padOscs = freqs.map((f, idx) => {
          const osc = this.ctx!.createOscillator();
          const g = this.ctx!.createGain();
          osc.type = idx === 2 ? 'sine' : 'triangle';
          osc.frequency.value = f;
          osc.detune.value = idx === 1 ? -4 : idx === 2 ? 5 : 0;
          g.gain.value = idx === 0 ? 0.065 : 0.036;
          osc.connect(g);
          g.connect(filter);
          osc.start();
          return osc;
        });
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.32, now, 0.35);
      }
      this.enabled = true;
      this.playChime(3);
    } catch {
      this.enabled = false;
    }
  }

  public mute() {
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0001, now, 0.25);
    }
    this.enabled = false;
  }

  /** 切幕/交互极轻清透泛音（0..6 对应五声音阶） */
  public playChime(index = 0) {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      const freq = PENTATONIC[Math.abs(index) % PENTATONIC.length];
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.075, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.9);
    } catch {
      // ignore
    }
  }

  /** 跨幕暗房快门与丝绸翻页声（根据方向微调音调） */
  public playTransition(dir: 1 | -1 = 1) {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(dir > 0 ? 150 : 250, now);
      osc.frequency.exponentialRampToValueAtTime(dir > 0 ? 270 : 155, now + 0.16);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.04, now + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.28);
    } catch {
      // ignore
    }
  }

  /** 精密单反快门微响（开合两段式短促带通脉冲） */
  public playShutter() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const buf = this.ensureNoiseBuffer();
    if (!buf) return;
    try {
      const now = this.ctx.currentTime;
      [0, 0.055].forEach((offset, idx) => {
        const src = this.ctx!.createBufferSource();
        src.buffer = buf;
        const bp = this.ctx!.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = idx === 0 ? 1850 : 1220;
        bp.Q.value = 1.6;
        const g = this.ctx!.createGain();
        g.gain.setValueAtTime(idx === 0 ? 0.09 : 0.055, now + offset);
        g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.045);
        src.connect(bp);
        bp.connect(g);
        g.connect(this.masterGain!);
        src.start(now + offset);
        src.stop(now + offset + 0.05);
      });
    } catch {
      // ignore
    }
  }

  /** 速度敏感玻璃球轻碰清鸣（自动节流防高频连响） */
  public playGlassClink(intensity = 0.5) {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const nowMs = performance.now();
    if (nowMs - this.lastClinkAt < 70) return;
    this.lastClinkAt = nowMs;
    try {
      const clamped = Math.max(0.15, Math.min(1, intensity));
      const now = this.ctx.currentTime;
      const base = 780 + clamped * 520 + (Math.random() - 0.5) * 90;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base, now);
      osc.frequency.exponentialRampToValueAtTime(base * 1.03, now + 0.08);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.045 * clamped, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.26);
    } catch {
      // ignore
    }
  }

  /** 古铜邮戳印落棉纸的温润低频闷响 */
  public playStampThud() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.09);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.16);
    } catch {
      // ignore
    }
  }

  /** 阵风拂过悬链挂画的渐次五声风铃 */
  public playWindRipple() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    [0, 2, 4, 5, 6].forEach((note, i) => {
      setTimeout(() => this.playChime(note), i * 85);
    });
  }

  /** 清脆 35mm 锯齿封条 / 纪念票根撕裂拟音（高频带通噪声包络 180ms） */
  public playPaperTear() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    try {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const len = Math.floor(ctx.sampleRate * 0.19);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.sin(t * Math.PI) * (0.65 + 0.35 * Math.sin(t * 48));
        ch[i] = (Math.random() * 2 - 1) * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, now);
      bp.frequency.exponentialRampToValueAtTime(3400, now + 0.18);
      bp.Q.value = 1.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.2);
    } catch {
      // ignore
    }
  }

  /** 拨动 24H 钟盘的瑞士表冠微咔哒 + 映射对应时段柔和音高 */
  public playClockTick(hour = 12) {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const nowMs = performance.now();
    if (nowMs - this.lastClockAt < 45) return;
    this.lastClockAt = nowMs;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const freq = 260 + ((hour % 24) / 24) * 320;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.65, now + 0.025);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.06, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.045);
    } catch {
      // ignore
    }
  }

  /** 精密金属光圈环 18ms 棘轮清脆咔哒声（节流 38ms） */
  public playApertureDetent() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const nowMs = performance.now();
    if (nowMs - this.lastDetentAt < 38) return;
    this.lastDetentAt = nowMs;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const bp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3200, now);
      bp.Q.value = 6.2;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1680, now);
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.018);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
      osc.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.028);
    } catch {
      // ignore
    }
  }

  /** 刮刮卡 / 擦雾指尖轻柔摩擦微响（节流 70ms） */
  public playScratchTick() {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const nowMs = performance.now();
    if (nowMs - this.lastScratchAt < 70) return;
    this.lastScratchAt = nowMs;
    const buf = this.ensureNoiseBuffer();
    if (!buf) return;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200 + Math.random() * 900, now);
      bp.Q.value = 2.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.04, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.07);
    } catch {
      // ignore
    }
  }
}

export const soundscape = new SoundscapeEngine();

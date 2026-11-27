import type { SoundEffectId } from "./types";

/**
 * محرّك أصوات مبني على Web Audio API — لا يحتاج ملفات صوتية خارجية،
 * وبالتالي يعمل الموقع بدون أي اعتماد على الشبكة.
 * مكتبة المؤثرات: تسجيل، دوران، توقف، اختيار لاعب، سؤال، فوز، تحدي.
 */

type ToneOptions = {
  frequency: number;
  duration: number;
  type?: OscillatorType;
  volume?: number;
  slideTo?: number;
  delay?: number;
};

class SoundEngine {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;
  private volume = 0.7;
  private noiseBuffer: AudioBuffer | null = null;
  private lastTick = 0;
  private lastRegister = 0;
  private enabled: Record<SoundEffectId, boolean> = {
    register: true,
    spin: true,
    stop: true,
    select: true,
    question: true,
    win: true,
    challenge: true,
  };

  setEffects(effects: Record<SoundEffectId, boolean>) {
    this.enabled = { ...this.enabled, ...effects };
  }

  private on(effect: SoundEffectId) {
    return this.enabled[effect] !== false;
  }

  get unlocked(): boolean {
    return this.context?.state === "running";
  }

  private override: boolean | null = null;
  private userMuted = false;

  setMuted(muted: boolean) {
    this.userMuted = muted;
    this.applyMute();
  }

  /** كتم/تشغيل خاص بالصفحة الحالية (مثل وضع البث) يتجاوز الإعداد العام */
  setOverride(muted: boolean | null) {
    this.override = muted;
    this.applyMute();
  }

  private applyMute() {
    const muted = this.override ?? this.userMuted;
    this.muted = muted;
    if (this.master && this.context) {
      this.master.gain.setTargetAtTime(
        muted ? 0 : this.volume,
        this.context.currentTime,
        0.05,
      );
    }
  }

  setVolume(volume: number) {
    this.volume = Math.min(1, Math.max(0, volume));
    if (this.master && this.context && !this.muted) {
      this.master.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.05);
    }
  }

  /** يجب استدعاؤها بعد أول تفاعل من المستخدم */
  unlock() {
    this.ensure();
  }

  private ensure(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.context) {
      const Ctor =
        window.AudioContext ||
        (window as typeof window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      this.context = new Ctor();
      this.master = this.context.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.context.destination);
    }
    if (this.context.state === "suspended") void this.context.resume();
    return this.context;
  }

  private get ready(): boolean {
    return !this.muted && this.volume > 0;
  }

  private tone({
    frequency,
    duration,
    type = "sine",
    volume = 0.2,
    slideTo,
    delay = 0,
  }: ToneOptions) {
    if (!this.ready) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, start);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  private noise(duration: number, volume = 0.12, filterFrom = 400, filterTo = 3000) {
    if (!this.ready) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    if (!this.noiseBuffer) {
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;
    }
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(filterFrom, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(filterTo, ctx.currentTime + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    source.start();
    source.stop(ctx.currentTime + duration);
  }

  click() {
    this.tone({ frequency: 520, duration: 0.06, type: "triangle", volume: 0.1, slideTo: 380 });
  }

  hover() {
    this.tone({ frequency: 760, duration: 0.035, type: "sine", volume: 0.035 });
  }

  tick(speedFactor = 1) {
    if (!this.ready || !this.on("spin")) return;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (now - this.lastTick < 26) return;
    this.lastTick = now;
    const pitch = 640 + Math.min(1, speedFactor) * 320;
    this.tone({
      frequency: pitch,
      duration: 0.035,
      type: "square",
      volume: 0.03 + Math.min(1, speedFactor) * 0.035,
      slideTo: pitch * 0.75,
    });
  }

  spinStart() {
    if (!this.on("spin")) return;
    this.noise(0.5, 0.09, 300, 2200);
    this.tone({ frequency: 180, duration: 0.45, type: "sawtooth", volume: 0.06, slideTo: 520 });
  }

  spinEnd() {
    if (!this.on("stop")) return;
    this.tone({ frequency: 523.25, duration: 0.18, type: "triangle", volume: 0.16 });
    this.tone({ frequency: 659.25, duration: 0.18, type: "triangle", volume: 0.16, delay: 0.1 });
    this.tone({ frequency: 783.99, duration: 0.3, type: "triangle", volume: 0.18, delay: 0.2 });
    this.noise(0.6, 0.07, 1800, 4200);
  }

  /** اختيار اللاعب — احتفال */
  fanfare() {
    if (!this.on("select")) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((frequency, index) => {
      this.tone({
        frequency,
        duration: 0.26,
        type: "triangle",
        volume: 0.15,
        delay: index * 0.09,
      });
    });
    this.tone({ frequency: 1567.98, duration: 0.7, type: "sine", volume: 0.14, delay: 0.48 });
    this.tone({ frequency: 523.25, duration: 0.8, type: "sawtooth", volume: 0.05, delay: 0.5 });
  }

  /** ظهور السؤال */
  reveal() {
    if (!this.on("question")) return;
    this.tone({ frequency: 320, duration: 0.12, type: "sine", volume: 0.1, slideTo: 900 });
    this.tone({ frequency: 900, duration: 0.25, type: "triangle", volume: 0.1, delay: 0.1 });
  }

  success() {
    this.tone({ frequency: 660, duration: 0.1, type: "triangle", volume: 0.13 });
    this.tone({ frequency: 880, duration: 0.16, type: "triangle", volume: 0.13, delay: 0.08 });
  }

  skip() {
    this.tone({ frequency: 440, duration: 0.1, type: "sine", volume: 0.1, slideTo: 220 });
  }

  /** تسجيل مشارك جديد — نغمة قصيرة لامعة (محدودة لتجنب الضجيج مع كثرة التسجيلات) */
  register() {
    if (!this.on("register")) return;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (now - this.lastRegister < 180) return;
    this.lastRegister = now;
    this.tone({ frequency: 880, duration: 0.09, type: "sine", volume: 0.12 });
    this.tone({ frequency: 1318.51, duration: 0.16, type: "triangle", volume: 0.1, delay: 0.07 });
  }

  /** صوت الفوز / الإجابة */
  win() {
    if (!this.on("win")) return;
    const notes = [659.25, 783.99, 987.77, 1318.51];
    notes.forEach((frequency, index) => {
      this.tone({ frequency, duration: 0.18, type: "triangle", volume: 0.14, delay: index * 0.08 });
    });
    this.noise(0.5, 0.05, 2400, 6000);
  }

  /** صوت التحدي — طبول وتوتر */
  challenge() {
    if (!this.on("challenge")) return;
    [0, 0.16, 0.32].forEach((delay, index) => {
      this.tone({ frequency: 110 + index * 20, duration: 0.14, type: "square", volume: 0.12, slideTo: 60, delay });
    });
    this.tone({ frequency: 220, duration: 0.5, type: "sawtooth", volume: 0.07, slideTo: 660, delay: 0.45 });
  }

  /** معاينة مؤثر من لوحة الإدارة (تتجاهل التعطيل) */
  preview(effect: SoundEffectId) {
    const previous = this.enabled[effect];
    this.enabled[effect] = true;
    if (effect === "register") {
      this.lastRegister = 0;
      this.register();
    } else if (effect === "spin") this.spinStart();
    else if (effect === "stop") this.spinEnd();
    else if (effect === "select") this.fanfare();
    else if (effect === "question") this.reveal();
    else if (effect === "win") this.win();
    else this.challenge();
    this.enabled[effect] = previous;
  }

  error() {
    this.tone({ frequency: 220, duration: 0.18, type: "square", volume: 0.09, slideTo: 150 });
  }
}

export const sound = new SoundEngine();

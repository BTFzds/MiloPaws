type OneShot = "meow" | "gun" | "wow";

const SOURCES: Record<OneShot, string> = {
  meow: "/audio/miao.mp3",
  gun: "/audio/gun.mp3",
  wow: "/audio/wow.mp3",
};

class CatAudio {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private graphReady = false;
  private master: GainNode | null = null;
  private buffer: AudioBuffer | null = null;
  private source: AudioBufferSourceNode | null = null;
  private loading: Promise<void> | null = null;
  private current = 0;

  private sfxGain: GainNode | null = null;
  private sfxVolume = 0.6;
  private flags = { typing: true, meow: true, gun: false, wow: true };
  private shots = new Map<OneShot, AudioBuffer>();
  private shotLoading = new Set<OneShot>();
  private lastClickAt = 0;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.setPurrIntensity(0);
  }

  /** Sound-effect switches, mirrored from the settings panel. */
  setSfx(options: Partial<{ typing: boolean; meow: boolean; gun: boolean; wow: boolean }>, volume?: number): void {
    this.flags = { ...this.flags, ...options };
    if (typeof volume === "number") this.sfxVolume = Math.max(0, Math.min(1, volume));
    if (this.sfxGain) this.sfxGain.gain.value = this.sfxVolume;
  }

  private context(): AudioContext | null {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  private ensureSfxGraph(): GainNode | null {
    const ctx = this.context();
    if (!ctx) return null;
    if (!this.sfxGain) {
      this.sfxGain = ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(ctx.destination);
    }
    return this.sfxGain;
  }

  private loadShot(kind: OneShot): void {
    if (this.shots.has(kind) || this.shotLoading.has(kind)) return;
    const ctx = this.ctx;
    if (!ctx) return;
    this.shotLoading.add(kind);
    fetch(SOURCES[kind])
      .then((response) => {
        if (!response.ok) throw new Error(`${kind} is unavailable`);
        return response.arrayBuffer();
      })
      .then((data) => ctx.decodeAudioData(data))
      .then((decoded) => this.shots.set(kind, decoded))
      .catch(() => undefined)
      .finally(() => this.shotLoading.delete(kind));
  }

  /** Play one of the sound files bundled in public/audio. */
  play(kind: OneShot): void {
    const enabled =
      (kind === "meow" && this.flags.meow) ||
      (kind === "gun" && this.flags.gun) ||
      (kind === "wow" && this.flags.wow);
    if (!enabled) return;
    const out = this.ensureSfxGraph();
    if (!out || !this.ctx) return;

    if (!this.shots.has(kind)) {
      this.loadShot(kind);
      return;
    }
    const buffer = this.shots.get(kind);
    if (!buffer) return;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(out);
    source.start();
  }

  /** A short synthesized key click, so typing reads as keystrokes without an asset. */
  playTyping(): void {
    if (!this.flags.typing) return;
    const now = performance.now();
    if (now - this.lastClickAt < 55) return;
    this.lastClickAt = now;

    const out = this.ensureSfxGraph();
    const ctx = this.ctx;
    if (!out || !ctx) return;

    const length = Math.floor(ctx.sampleRate * 0.035);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      const decay = Math.pow(1 - i / length, 3.2);
      channel[i] = (Math.random() * 2 - 1) * decay * 0.55;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1500 + Math.random() * 900;
    filter.Q.value = 1.1;
    const gain = ctx.createGain();
    gain.gain.value = 0.5;
    source.connect(filter).connect(gain).connect(out);
    source.start();
  }

  private ensureGraph(): boolean {
    if (!this.enabled) return false;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    if (this.graphReady) {
      if (!this.buffer && !this.loading) this.loading = this.loadBuffer();
      return true;
    }

    const master = this.ctx.createGain();
    master.gain.value = 0;
    master.connect(this.ctx.destination);
    this.master = master;
    this.graphReady = true;
    this.loading = this.loadBuffer();
    return true;
  }

  private async loadBuffer(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    try {
      const response = await fetch("/audio/purring-cat.mp3");
      if (!response.ok) throw new Error("purring audio is unavailable");
      this.buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      if (this.current > 0.01) this.startSource();
    } catch {
      this.buffer = null;
    } finally {
      this.loading = null;
    }
  }

  private startSource(): void {
    if (this.source || !this.ctx || !this.master || !this.buffer) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffer;
    source.loop = true;
    source.connect(this.master);
    source.start();
    this.source = source;
  }

  setPurrIntensity(intensity: number): void {
    const target = this.enabled ? Math.max(0, Math.min(1, intensity)) : 0;
    if (target <= 0.01 && !this.graphReady) return;
    if (Math.abs(target - this.current) < 0.005) return;
    this.current = target;

    if (target > 0.01 && !this.ensureGraph()) return;
    if (!this.ctx || !this.master) return;
    if (target > 0.01 && this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    if (target > 0.01) this.startSource();

    const now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(target * 0.55, now, target > 0.01 ? 0.14 : 0.22);
  }
}

export const catAudio = new CatAudio();

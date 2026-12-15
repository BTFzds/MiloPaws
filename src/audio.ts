export type KeyboardSound = "click" | "miao" | "realgun" | "wow" | "gang" | "niganma" | "xiannv";

const KEY_SOUND_FILES: Record<Exclude<KeyboardSound, "click">, string> = {
  miao: "/audio/miao.mp3",
  realgun: "/audio/gun.mp3",
  wow: "/audio/wow.mp3",
  gang: "/audio/gang.mp3",
  niganma: "/audio/niganma.mp3",
  xiannv: "/audio/xiannv.mp3",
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

  private keyGain: GainNode | null = null;
  private keySound: KeyboardSound = "click";
  private volume = 0.6;
  private sounds = new Map<string, AudioBuffer>();
  private soundLoading = new Set<string>();
  private lastKeyAt = 0;
  /** Per-key overrides, e.g. { Enter: "realgun" }. */
  private special: Record<string, string> = {};
  /** Uploaded sounds: id -> data URL. */
  private custom = new Map<string, string>();

  setSpecial(special: Record<string, string>): void {
    this.special = special;
  }

  setCustomSounds(entries: { id: string; data: string }[]): void {
    this.custom = new Map(entries.map((entry) => [entry.id, entry.data]));
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.setPurrIntensity(0);
  }

  /** Which sound plays for a key press (mirrored from the settings panel). */
  setKeyboard(sound: KeyboardSound, volume?: number): void {
    this.keySound = sound;
    if (typeof volume === "number") this.volume = Math.max(0, Math.min(1, volume));
    if (this.keyGain) this.keyGain.gain.value = this.volume;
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

  private ensureKeyGraph(): GainNode | null {
    const ctx = this.context();
    if (!ctx) return null;
    if (!this.keyGain) {
      this.keyGain = ctx.createGain();
      this.keyGain.gain.value = this.volume;
      this.keyGain.connect(ctx.destination);
    }
    return this.keyGain;
  }

  private loadSound(url: string): void {
    if (this.sounds.has(url) || this.soundLoading.has(url)) return;
    const ctx = this.ctx;
    if (!ctx) return;
    this.soundLoading.add(url);
    fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`${url} is unavailable`);
        return response.arrayBuffer();
      })
      .then((data) => ctx.decodeAudioData(data))
      .then((decoded) => this.sounds.set(url, decoded))
      .catch(() => undefined)
      .finally(() => this.soundLoading.delete(url));
  }

  private playSample(url: string): boolean {
    const out = this.ensureKeyGraph();
    if (!out || !this.ctx) return true; // no audio context: don't fall through and double-play
    if (!this.sounds.has(url)) {
      this.loadSound(url);
      return true;
    }
    const buffer = this.sounds.get(url);
    if (!buffer) return true;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(out);
    source.start();
    return true;
  }

  /** The cat's own meow — played on petting, double click and dragging. */
  playMeow(): void {
    this.playSample(KEY_SOUND_FILES.miao);
  }

  private urlFor(id: string): string | null {
    if (id.startsWith("custom:")) return this.custom.get(id.slice("custom:".length)) ?? null;
    return (KEY_SOUND_FILES as Record<string, string>)[id] ?? null;
  }

  /** The sound for one key press: a bundled sample, an uploaded one, or a synthesized click. */
  playKey(code?: string): void {
    const now = performance.now();
    if (now - this.lastKeyAt < 45) return;
    this.lastKeyAt = now;

    const id = (code && this.special[code]) || this.keySound;
    if (id && id !== "click") {
      const url = this.urlFor(id);
      if (url) this.playSample(url);
      return;
    }

    const out = this.ensureKeyGraph();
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

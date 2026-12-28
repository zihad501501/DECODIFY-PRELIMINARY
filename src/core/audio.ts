import { SONGS, type Song } from '@/core/music';
import type { MusicTrack } from '@/types';

const MUTE_KEY = 'decodify.muted.v1';
/** Lifts effects above the music. Checked by rendering both offline. */
const EFFECTS_GAIN = 2.6;

export type SfxName =
  | 'jump'
  | 'airJump'
  | 'dash'
  | 'coin'
  | 'fragment'
  | 'stomp'
  | 'spring'
  | 'shatter'
  | 'checkpoint'
  | 'hurt'
  | 'death'
  | 'shoot'
  | 'complete'
  | 'select'
  | 'talk'
  | 'radio'
  | 'fold'
  | 'unfold'
  | 'clank'
  | 'press'
  | 'arc'
  | 'ember'
  | 'charge'
  | 'roar'
  | 'slam'
  | 'bossHit'
  | 'shutter';

function noteFreq(semitonesFromC4: number): number {
  return 261.6256 * Math.pow(2, semitonesFromC4 / 12);
}

/**
 * Zero-asset Web Audio synthesizer and look-ahead sequencer.
 *
 * Songs live in `music.ts`. Notes are scheduled on the audio clock slightly
 * ahead of time, so the beat holds steady even when a frame runs long.
 *
 * Voice clips (see `voice.ts`) are played through the same mix.
 *
 * Works offline, respects browser
 * autoplay policies (unlocks on the first user gesture), and persists mute
 * state in localStorage. Safe to call in Node / headless tests.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  /** True while the player is elsewhere: window minimised, tab hidden or unfocused. */
  private away = false;
  private currentTrack: MusicTrack | null = null;
  private step = 0;
  private nextStepAt = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private effects: GainNode | null = null;
  private clip: AudioBufferSourceNode | null = null;
  private echo: DelayNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private coinCombo = 0;
  private lastCoinAt = 0;

  constructor() {
    try {
      if (typeof localStorage !== 'undefined') {
        this.muted = localStorage.getItem(MUTE_KEY) === '1';
      }
    } catch {
      this.muted = false;
    }

    if (typeof window !== 'undefined') {
      const unlock = () => {
        // A click or key press proves the player is here.
        this.away = false;
        this.ensureContext();
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });

      // Timers and Web Audio both keep running in the background, so the whole
      // mix has to be stopped by hand. `blur` covers apps and browsers that do
      // not report a minimised window as hidden.
      document.addEventListener('visibilitychange', () => this.setAway(document.hidden));
      window.addEventListener('blur', () => this.setAway(true));
      window.addEventListener('focus', () => this.setAway(document.hidden));
      window.addEventListener('pagehide', () => this.setAway(true));
      window.addEventListener('pageshow', () => this.setAway(document.hidden));
    }
  }

  get isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
      }
    } catch {
      // ignore private-mode quota issues
    }
    if (!this.muted) this.ensureContext();
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  /** Freeze every sound while away, and carry on from the same spot after. */
  private setAway(away: boolean): void {
    this.away = away;
    if (!this.ctx) return;
    const change = away ? this.ctx.suspend() : this.ctx.resume();
    void change.catch(() => undefined);
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      try {
        this.ctx = new AudioCtor();
        this.buildGraph(this.ctx);
        if (this.away) void this.ctx.suspend().catch(() => undefined);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended' && !this.away) {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  /** Everything runs through one compressor, so busy moments never clip. */
  private buildGraph(ctx: BaseAudioContext): void {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 8;
    limiter.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    this.master.connect(limiter);

    this.effects = ctx.createGain();
    this.effects.connect(this.master);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.8;
    this.musicBus.connect(this.master);

    this.echo = ctx.createDelay(1);
    this.echo.delayTime.value = 0.32;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.34;
    this.echo.connect(feedback).connect(this.echo);
    this.echo.connect(this.musicBus);

    const length = Math.floor(ctx.sampleRate * 0.5);
    this.noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  }

  /** Lower the music while somebody is talking. */
  duck(down: boolean): void {
    if (!this.musicBus || !this.ctx) return;
    this.musicBus.gain.setTargetAtTime(down ? 0.3 : 0.8, this.ctx.currentTime, 0.12);
  }

  playMusic(track: MusicTrack): void {
    if (this.currentTrack === track && this.timer !== null) return;
    this.stopMusic();
    this.currentTrack = track;
    this.step = 0;
    this.nextStepAt = 0;
    if (typeof window === 'undefined') return;
    this.timer = setInterval(() => this.pump(SONGS[track]), 50);
  }

  private pump(song: Song): void {
    const ctx = this.ctx;
    if (this.muted || !ctx || ctx.state !== 'running') return;
    const stepLen = 15 / song.bpm;
    // After a pause or a hidden tab, start again from now instead of rushing.
    if (this.nextStepAt < ctx.currentTime) this.nextStepAt = ctx.currentTime + 0.06;
    while (this.nextStepAt < ctx.currentTime + 0.2) {
      this.playStep(song, this.step, this.nextStepAt, stepLen);
      this.step = (this.step + 1) % (song.chords.length * 16);
      this.nextStepAt += stepLen;
    }
  }

  stopMusic(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.currentTrack = null;
  }

  private playStep(song: Song, step: number, at: number, len: number): void {
    const bus = this.musicBus;
    if (!bus) return;
    const beat = step % 16;
    const chord = song.chords[Math.floor(step / 16)];
    const g = song.gain;

    if (beat === 0) {
      for (const note of chord) {
        this.voice(noteFreq(note), at, len * 15.5, 'sawtooth', 0.02 * g, { cutoff: 900, attack: 0.12, detune: 7 });
      }
    }
    const bass = song.bass[beat];
    if (bass !== '.') {
      const root = chord[0] - 24 + (bass === 'o' ? 12 : 0);
      this.voice(noteFreq(root), at, len * 1.7, 'sawtooth', 0.12 * g, { cutoff: 420 });
      this.voice(noteFreq(root), at, len * 1.7, 'sine', 0.12 * g, {});
    }
    if (song.arp && step % 2 === 0) {
      const note = chord[(step / 2) % chord.length] + 12 + ((step / 2) % 4 === 3 ? 12 : 0);
      this.voice(noteFreq(note), at, len * 1.4, 'triangle', 0.035 * g, { echo: true });
    }
    for (const [start, note, length] of song.lead) {
      if (start !== step) continue;
      this.voice(noteFreq(note), at, len * length, song.leadWave, 0.05 * g, {
        cutoff: 2600,
        attack: 0.015,
        detune: 5,
        echo: true,
      });
    }
    if (song.kick[beat] === 'x') this.kick(at, 0.34 * g);
    if (song.snare[beat] === 'x') this.hiss(at, 0.15, 0.13 * g, 1700);
    if (song.hat[beat] === 'x') this.hiss(at, 0.04, 0.035 * g, 7000);
    if (song.anvil?.[beat] === 'x') this.anvil(at, 0.04 * g, bus);
  }

  private voice(
    freq: number,
    at: number,
    duration: number,
    wave: OscillatorType,
    volume: number,
    o: { cutoff?: number; attack?: number; detune?: number; echo?: boolean },
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const gain = ctx.createGain();
    const attack = o.attack ?? 0.006;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(volume, at + attack);
    gain.gain.setTargetAtTime(volume * 0.55, at + attack, duration * 0.4);
    gain.gain.setTargetAtTime(0.0001, at + duration * 0.85, duration * 0.06 + 0.01);
    let head: AudioNode = gain;
    if (o.cutoff) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = o.cutoff;
      filter.connect(gain);
      head = filter;
    }
    const end = at + duration + 0.12;
    for (const cents of o.detune ? [-o.detune, o.detune] : [0]) {
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.value = freq;
      osc.detune.value = cents;
      osc.connect(head);
      osc.start(at);
      osc.stop(end);
    }
    gain.connect(this.musicBus);
    if (o.echo && this.echo) gain.connect(this.echo);
  }

  private kick(at: number, volume: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(130, at);
    osc.frequency.exponentialRampToValueAtTime(44, at + 0.11);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
    osc.connect(gain).connect(this.musicBus);
    osc.start(at);
    osc.stop(at + 0.24);
  }

  private hiss(at: number, duration: number, volume: number, highpass: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = highpass;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    src.connect(filter).connect(gain).connect(this.musicBus);
    src.start(at, 0, duration + 0.02);
  }

  /** Two clashing tones and a fast decay: struck sheet metal. */
  private anvil(at: number, volume: number, out: AudioNode): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.26);
    gain.connect(out);
    for (const f of [617, 941, 1483]) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = f;
      osc.connect(gain);
      osc.start(at);
      osc.stop(at + 0.28);
    }
  }

  /** Play an effect. `level` (0-1) makes distant things quieter. */
  play(name: SfxName, level = 1): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    if (this.effects) {
      this.effects.gain.setValueAtTime(EFFECTS_GAIN * Math.max(0, Math.min(1, level)), now);
    }
    switch (name) {
      case 'jump':
        this.sweep(240, 560, 0.11, 'square', 0.09);
        break;
      case 'airJump':
        this.sweep(360, 820, 0.12, 'triangle', 0.11);
        break;
      case 'dash':
        this.sweep(720, 180, 0.13, 'sawtooth', 0.1);
        this.noise(0.08, 0.06);
        break;
      case 'coin': {
        const ms = performance.now();
        this.coinCombo = ms - this.lastCoinAt < 850 ? Math.min(this.coinCombo + 1, 7) : 0;
        this.lastCoinAt = ms;
        const base = 780 * Math.pow(1.06, this.coinCombo);
        this.tone(base, 0.06, 'square', 0.08, now);
        this.tone(base * 1.25, 0.09, 'square', 0.08, now + 0.055);
        break;
      }
      case 'fragment':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
          this.tone(f, 0.12, 'triangle', 0.11, now + i * 0.055),
        );
        break;
      case 'stomp':
        this.sweep(320, 90, 0.11, 'square', 0.11);
        this.tone(540, 0.06, 'triangle', 0.07, now + 0.04);
        break;
      case 'spring':
        this.sweep(220, 940, 0.2, 'triangle', 0.13);
        break;
      case 'shatter':
        this.noise(0.14, 0.12);
        this.sweep(260, 75, 0.14, 'sawtooth', 0.1);
        break;
      case 'checkpoint':
        [440, 554.37, 659.25, 880].forEach((f, i) =>
          this.tone(f, 0.11, 'sine', 0.1, now + i * 0.06),
        );
        break;
      case 'hurt':
        this.sweep(260, 110, 0.18, 'sawtooth', 0.12);
        break;
      case 'death':
        [360, 290, 220, 140].forEach((f, i) =>
          this.tone(f, 0.11, 'sawtooth', 0.1, now + i * 0.08),
        );
        break;
      case 'shoot':
        this.sweep(620, 220, 0.09, 'square', 0.06);
        break;
      case 'complete':
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
          this.tone(f, 0.16, 'square', 0.09, now + i * 0.085),
        );
        break;
      case 'select':
        this.tone(660, 0.045, 'triangle', 0.07, now);
        break;
      case 'talk':
        this.tone(420 + Math.random() * 140, 0.04, 'square', 0.05, now);
        break;
      case 'radio':
        [980, 1310].forEach((f, i) => this.tone(f, 0.035, 'square', 0.035, now + i * 0.05));
        break;
      case 'fold':
        // Ratchet clicks closing in, then a latch.
        [0, 0.045, 0.08, 0.106, 0.124].forEach((t, i) =>
          this.tone(300 + i * 95, 0.03, 'square', 0.07, now + t),
        );
        this.anvil(now + 0.15, 0.045, this.out());
        break;
      case 'unfold':
        [0, 0.03, 0.065, 0.11].forEach((t, i) =>
          this.tone(640 - i * 110, 0.035, 'square', 0.07, now + t),
        );
        this.sweep(150, 330, 0.16, 'triangle', 0.1);
        break;
      case 'clank':
        this.anvil(now, 0.07, this.out());
        break;
      case 'press':
        this.sweep(110, 42, 0.2, 'triangle', 0.28);
        this.anvil(now, 0.05, this.out());
        this.noise(0.12, 0.08);
        break;
      case 'arc':
        this.sweep(1700, 420, 0.12, 'sawtooth', 0.025);
        break;
      case 'ember':
        this.sweep(200, 520, 0.14, 'sawtooth', 0.05);
        this.noise(0.1, 0.05);
        break;
      case 'charge':
        this.sweep(90, 260, 0.34, 'sawtooth', 0.09);
        break;
      case 'roar':
        this.sweep(150, 46, 0.8, 'sawtooth', 0.16);
        this.sweep(97, 40, 0.9, 'square', 0.1);
        this.noise(0.6, 0.07);
        break;
      case 'slam':
        this.sweep(130, 40, 0.4, 'triangle', 0.36);
        this.noise(0.25, 0.14);
        break;
      case 'bossHit':
        this.anvil(now, 0.1, this.out());
        this.sweep(520, 110, 0.24, 'square', 0.12);
        break;
      case 'shutter':
        this.tone(170, 0.05, 'square', 0.05, now);
        this.anvil(now + 0.2, 0.025, this.out());
        break;
    }
  }

  private out(): AudioNode {
    return this.effects as AudioNode;
  }

  /** Decode a compressed clip. Resolves to null when audio is unavailable. */
  async decode(data: ArrayBuffer): Promise<AudioBuffer | null> {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    return ctx.decodeAudioData(data).catch(() => null);
  }

  /** Play a voice clip, replacing any clip still running, and duck the music. */
  playClip(buffer: AudioBuffer): void {
    this.stopClip();
    const ctx = this.ctx;
    if (!ctx || !this.master || this.muted || ctx.state !== 'running') return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.master);
    source.onended = () => {
      if (this.clip !== source) return;
      this.clip = null;
      this.duck(false);
    };
    this.clip = source;
    this.duck(true);
    source.start();
  }

  stopClip(): void {
    const clip = this.clip;
    this.clip = null;
    if (!clip) return;
    clip.stop();
    this.duck(false);
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startAt?: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = startAt ?? ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(this.out());
    osc.start(t0);
    osc.stop(t0 + duration + 0.01);
  }

  private sweep(
    fromFreq: number,
    toFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime + 0.005;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fromFreq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, toFreq), t0 + duration);
    // Hold before fading, or most of the sound is gone before it is heard.
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.setValueAtTime(volume, t0 + duration * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(this.out());
    osc.start(t0);
    osc.stop(t0 + duration + 0.01);
  }

  private noise(duration: number, volume: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    src.connect(gain);
    gain.connect(this.out());
    src.start();
  }
}

export const sfx = new SoundEngine();

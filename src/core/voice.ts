import { currentHero } from '@/config/heroes';
import { sfx } from '@/core/audio';
import { bus } from '@/core/EventBus';
import voiceLines from '@/data/voiceLines.json';

export type VoiceKey = keyof typeof voiceLines;

/** Moments a hero can react to. Each has lines in `src/data/voiceLines.json`. */
export type Moment = 'start' | 'chat' | 'hurt' | 'checkpoint' | 'boss' | 'lose' | 'win' | 'pick';

const KEY = 'decodify.voice.v1';
/** Shortest gap before an unimportant line, ms. */
const GAP_MS = 7000;

/** Every line a hero has for a moment. Exported for the unit tests. */
export function linesFor(heroId: string, moment: Moment): VoiceKey[] {
  const prefix = `${heroId}.${moment}.`;
  return (Object.keys(voiceLines) as VoiceKey[]).filter((key) => key.startsWith(prefix));
}

/**
 * Spoken lines. Each one always shows a subtitle; the clip in `public/voice/`
 * plays on top when sound is on. A missing clip is simply silent.
 */
class VoiceBox {
  private enabled = true;
  private lastAt = -Infinity;
  private lastKey: Partial<Record<string, VoiceKey>> = {};
  private clips = new Map<VoiceKey, Promise<AudioBuffer | null>>();
  private turn = 0;

  constructor() {
    try {
      if (typeof localStorage !== 'undefined') this.enabled = localStorage.getItem(KEY) !== '0';
    } catch {
      this.enabled = true;
    }
  }

  get isOn(): boolean {
    return this.enabled;
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    if (!this.enabled) this.stop();
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, this.enabled ? '1' : '0');
    } catch {
      // ignore private-mode quota issues
    }
    return this.enabled;
  }

  /** Let the current hero react. Unimportant lines wait their turn. */
  react(moment: Moment, important = false): void {
    if (!important && Date.now() - this.lastAt < GAP_MS) return;
    const hero = currentHero().id;
    const options = linesFor(hero, moment);
    const slot = `${hero}.${moment}`;
    // Avoid saying the same thing twice in a row.
    const fresh = options.filter((key) => key !== this.lastKey[slot]);
    const pool = fresh.length > 0 ? fresh : options;
    const key = pool[Math.floor(Math.random() * pool.length)];
    if (!key) return;
    this.lastKey[slot] = key;
    this.say(key);
  }

  say(key: VoiceKey): void {
    if (!this.enabled) return;
    this.lastAt = Date.now();
    const text = voiceLines[key];
    const speaker = key.split('.')[0].toUpperCase();
    bus.emit('voice:line', { speaker, text, ms: 1500 + text.length * 55 });
    const turn = ++this.turn;
    if (sfx.isMuted) return;
    void this.load(key).then((buffer) => {
      if (buffer && turn === this.turn && this.enabled) sfx.playClip(buffer);
    });
  }

  stop(): void {
    this.turn += 1;
    sfx.stopClip();
  }

  private load(key: VoiceKey): Promise<AudioBuffer | null> {
    let clip = this.clips.get(key);
    if (!clip) {
      clip = fetch(`voice/${key}.mp3`)
        .then((response) => (response.ok ? response.arrayBuffer() : null))
        .then((data) => (data ? sfx.decode(data) : null))
        .catch(() => null);
      this.clips.set(key, clip);
    }
    return clip;
  }
}

export const voice = new VoiceBox();

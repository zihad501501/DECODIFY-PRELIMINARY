import { ask, askLines } from '@/ai/client';
import { bus } from '@/core/EventBus';
import type { Npc } from '@/entities/Npc';

export interface OracleContext {
  levelId: string;
  levelName: string;
  theme?: string;
  deaths: number;
  fragments: number;
  fragmentsTotal: number;
}

const OFFLINE_HINTS: Record<string, string> = {
  meadow: 'ORACLE TIP: Press Shift or X in mid-air to Data-Dash across wide gaps and break magenta blocks.',
  dusk: 'ORACLE TIP: Hold S or Down on wooden platforms to drop through, and dash through Glitch Bugs.',
  cave: 'ORACLE TIP: Jump + Double-Jump + Dash gives maximum reach across the Overclock Canyon.',
  neon: 'ORACLE TIP: Dash directly into red Firewall Packets to slice them mid-flight for +25 points!',
  glitch: 'ORACLE TIP: Hit the green Checkpoint terminals to bank your Cipher Fragments before tough jumps.',
};

/**
 * Non-blocking background enhancement of ORACLE's dialogue.
 * Never stalls gameplay; authored JSON lines remain active if offline.
 */
export function enhanceNpcDialogue(npc: Npc, context: OracleContext): void {
  const prompt = [
    `You are ${npc.npcName}, an AI terminal inside the cyber-platformer Decodify.`,
    `Player BIT is in level ${context.levelId} ("${context.levelName}", theme: ${context.theme ?? 'meadow'}).`,
    `Deaths so far: ${context.deaths}. Cipher Fragments collected: ${context.fragments}/${context.fragmentsTotal}.`,
    `Write exactly 3 crisp lines (max 11 words each) reacting to the stage and hinting at Dash (Shift/X) or hazards.`,
    `Plain text lines only, no quotes, no numbering.`,
  ].join(' ');

  void askLines(prompt, { temperature: 0.7 }).then((lines) => {
    if (!npc.active) return;
    if (lines && lines.length > 0) {
      npc.setLines(lines.slice(0, 3));
      bus.emit('ai:status', { online: true, label: 'ORACLE LIVE' });
    } else {
      bus.emit('ai:status', { online: false, label: 'OFFLINE FALLBACK' });
    }
  });
}

/**
 * Triggered after repeated deaths on a stage: fetches a one-line tactical
 * tip from the LLM, falling back to a curated theme tip if offline.
 */
export function requestAdaptiveHint(context: OracleContext): void {
  const fallback = OFFLINE_HINTS[context.theme ?? 'meadow'] ?? OFFLINE_HINTS.meadow;
  const prompt = `In 1 short sentence (max 14 words), give BIT a helpful platforming tip for "${context.levelName}" (${context.theme ?? 'neon'} theme) after ${context.deaths} deaths. Mention Dash (Shift/X) or double jump.`;

  void ask(prompt, { temperature: 0.6 }).then((reply) => {
    const tip = reply ? `ORACLE: ${reply.replace(/^["']|["']$/g, '').slice(0, 96)}` : fallback;
    bus.emit('toast', { text: tip });
  });
}

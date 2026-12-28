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
  meadow: 'ORACLE: Dash with Shift in mid-air to cross wide gaps and break cracked blocks.',
  dusk: 'ORACLE: Hold Down on a girder to drop through it, and dash through Kites.',
  cave: 'ORACLE: Jump, jump again, then dash. Nothing reaches further.',
  neon: 'ORACLE: Dash straight into a rivet to knock it away.',
  glitch: 'ORACLE: Touch a checkpoint before you try the hard jump.',
  foundry: 'ORACLE: A press shakes just before it drops. Go right after it rises.',
  slag: 'ORACLE: A dash passes through arcs. Land on a Pincer, never in front of it.',
  furnace: 'ORACLE: Keep moving while KILN hovers. Strike only when the door is open.',
};

/**
 * Non-blocking background enhancement of ORACLE's dialogue.
 * Never stalls gameplay; authored JSON lines remain active if offline.
 */
export function enhanceNpcDialogue(npc: Npc, context: OracleContext): void {
  const prompt = [
    `You are ${npc.npcName}, an AI terminal inside the cyber-platformer Decodify.`,
    `The player, a small folding robot, is in level ${context.levelId} ("${context.levelName}", theme: ${context.theme ?? 'meadow'}).`,
    `Deaths so far: ${context.deaths}. Cipher Fragments collected: ${context.fragments}/${context.fragmentsTotal}.`,
    `Write exactly 3 crisp lines (max 11 words each) reacting to the stage and hinting at Dash (Shift), Fold (C) or hazards.`,
    `Plain text lines only, no quotes, no numbering.`,
  ].join(' ');

  void askLines(prompt, { temperature: 0.7 }).then((lines) => {
    if (!npc.active) return;
    if (lines && lines.length > 0) {
      npc.setLines(lines.slice(0, 3));
      bus.emit('ai:status', { online: true, label: 'ORACLE LIVE' });
    }
    // Offline, the authored lines simply stay: nothing for the player to notice.
  });
}

/**
 * Triggered after repeated deaths on a stage: fetches a one-line tactical
 * tip from the LLM, falling back to a curated theme tip if offline.
 */
export function requestAdaptiveHint(context: OracleContext): void {
  const fallback = OFFLINE_HINTS[context.theme ?? 'meadow'] ?? OFFLINE_HINTS.meadow;
  const prompt = `In 1 short sentence (max 14 words), give the player a helpful platforming tip for "${context.levelName}" (${context.theme ?? 'neon'} theme) after ${context.deaths} deaths. Mention Dash (Shift/X) or double jump.`;

  void ask(prompt, { temperature: 0.6 }).then((reply) => {
    const tip = reply ? `ORACLE: ${reply.replace(/^["']|["']$/g, '').slice(0, 96)}` : fallback;
    bus.emit('toast', { text: tip });
  });
}

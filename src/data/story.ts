/** All story text in one place, so writers never have to touch scene code. */

export interface StoryPanel {
  /** Which illustration StoryScene draws. */
  art: 'grid' | 'collector' | 'burning' | 'crew' | 'road' | 'cooling' | 'cipher' | 'recheck' | 'wave';
  title: string;
  text: string;
}

export const INTRO: StoryPanel[] = [
  {
    art: 'grid',
    title: 'THE GRID',
    text: 'Every machine on the Grid can change its shape. The pattern that lets them do it is called the Cipher.',
  },
  {
    art: 'collector',
    title: 'THE COLLECTOR',
    text: 'KILN was the garbage collector. It swept up whatever nobody was using any more, and for a long time it was good at the job.',
  },
  {
    art: 'burning',
    title: 'THE LAST SWEEP',
    text: 'One night it lost a single line of its own rules. It checked the Grid again and found that everything was garbage. It smashed the Cipher and lit the furnaces.',
  },
  {
    art: 'crew',
    title: 'THREE NAMES LEFT',
    text: 'A debugger, a signal runner and a dock hauler were near the end of the list. A splinter of the Cipher found each of them, and they learned to fold.',
  },
  {
    art: 'road',
    title: 'THREE SECTORS AWAY',
    text: 'Collect the Cipher Fragments. Cross the Boot Sector and the Data Grid. Reach the Foundry before KILN finishes its list.',
  },
];

export const ENDING: StoryPanel[] = [
  {
    art: 'cooling',
    title: 'THE FURNACE COOLS',
    text: 'KILN sinks to the floor. It is not broken. It is waiting for its next instruction.',
  },
  {
    art: 'cipher',
    title: 'THE MISSING LINE',
    text: 'Laid side by side, the fragments become the Cipher again, and it reads itself out. It is the rule KILN lost: KEEP WHAT IS STILL LOVED.',
  },
  {
    art: 'recheck',
    title: 'ONE MORE CHECK',
    text: 'KILN runs the sweep again, slowly this time. Every machine on the Grid passes.',
  },
  {
    art: 'wave',
    title: 'DECODED',
    text: 'The furnaces go dark. On the Press Floor, an old scrap crate unfolds, stands up, and waves.',
  },
];

export interface Briefing {
  text: string;
  threat: { texture: string; frame: number; name: string; tip: string };
}

const SLAGLING = {
  texture: 'walker',
  frame: 0,
  name: 'Slagling',
  tip: 'Walks its beat and never looks up. Stomp it, dash it, or roll straight over it.',
};
const KITE = {
  texture: 'bug',
  frame: 0,
  name: 'Cinder Kite',
  tip: 'Rides the hot air in waves. Dash through it in mid-air to get your dash back.',
};
const TURRET = {
  texture: 'sentry',
  frame: 0,
  name: 'Rivet Turret',
  tip: 'Glows before it fires. Dash into the shot to knock it away.',
};
const STOWAWAY = {
  texture: 'stowaway',
  frame: 3,
  name: 'Stowaway',
  tip: 'Looks like a crate until you walk past. If a crate has an eye-slit, keep your distance.',
};
const PINCER = {
  texture: 'pincer',
  frame: 0,
  name: 'Pincer',
  tip: 'Armoured in front. Let it charge into a wall, or land on its back.',
};
const KILN = {
  texture: 'kiln',
  frame: 0,
  name: 'KILN',
  tip: 'Its shell shrugs off everything. After it slams, the furnace door opens. That is your chance.',
};

export const BRIEFINGS: Record<string, Briefing> = {
  '1-1': {
    text: 'The Boot Sector is overgrown but still running. Learn what your new body can do before the sweepers notice you.',
    threat: SLAGLING,
  },
  '1-2': {
    text: 'Smoke on the horizon. KILN has sent Kites ahead of it to mark what burns first.',
    threat: KITE,
  },
  '1-3': {
    text: 'An old relay tower climbs out of the canyon. ORACLE thinks a fragment is still wired into the top of it.',
    threat: STOWAWAY,
  },
  '2-1': {
    text: 'The Data Grid used to carry messages. Now its turrets read every traveller as spam.',
    threat: TURRET,
  },
  '2-2': {
    text: 'The Grid core is coming apart. The only road to the Foundry runs through the middle of it.',
    threat: KITE,
  },
  '3-1': {
    text: 'This is where the Grid is flattened into sheet metal. The presses keep perfect time, so listen for the beat.',
    threat: STOWAWAY,
  },
  '3-2': {
    text: 'The slag channel feeds the main furnace. Nothing with feet was ever meant to cross it.',
    threat: PINCER,
  },
  '3-3': {
    text: 'KILN has reached the last page of its list. There is one name left on it, and it is yours.',
    threat: KILN,
  },
};

export const DEFAULT_BRIEFING: Briefing = {
  text: 'An unmapped sector. ORACLE has no record of it, which means KILN may not either.',
  threat: TURRET,
};

export const CREDITS: Array<{ heading: string; lines: string[] }> = [
  {
    heading: 'TEAM JnU_Noobs',
    lines: [
      'Sarkar Sadman Ragib Mugdho',
      'Md. Anisur Rahman Zihad',
      'Joyanonda Gosh',
      'Md. Arifur Rahman',
    ],
  },
  {
    heading: 'ART, MUSIC AND STORY',
    lines: [
      'Every character is original to this game.',
      'Sprites are drawn in code. Music and effects are synthesised live.',
      'Voices: eSpeak NG, processed into robots with FFmpeg.',
      'Made with the help of Claude (Anthropic).',
    ],
  },
  {
    heading: 'BUILT WITH',
    lines: ['Phaser 3 (MIT)  ·  TypeScript  ·  Vite', 'Decodify starter kit, Decode December 2026'],
  },
  {
    heading: 'INSPIRATION',
    lines: [
      'Transforming-robot stories, including Transformers, which is a trademark of Hasbro and TOMY. This student game is not affiliated with or endorsed by them, and uses none of their characters, art or music.',
    ],
  },
];

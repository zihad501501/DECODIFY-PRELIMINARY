/** Paint jobs. Cosmetic only: the sprite sheet is redrawn in place. */
export interface Paint {
  id: string;
  name: string;
  /** Main plating. */
  shell: string;
  shellDark: string;
  shellLight: string;
  /** Scarf and wheel notches. */
  accent: string;
  /** Eyes and hub light. */
  glow: string;
}

/** Index 0 means "factory": each hero then uses its own colours. */
export const PAINTS: Paint[] = [
  { id: 'factory', name: 'Factory', shell: '', shellDark: '', shellLight: '', accent: '', glow: '' },
  { id: 'fern', name: 'Fern', shell: '#6fcf7a', shellDark: '#2f7d4c', shellLight: '#d3f7c8', accent: '#ff9a4a', glow: '#f7ffd9' },
  { id: 'orchid', name: 'Orchid', shell: '#b08cf0', shellDark: '#6646a8', shellLight: '#e8dbff', accent: '#4fe0b8', glow: '#e8fff6' },
  { id: 'porcelain', name: 'Porcelain', shell: '#e6e2d6', shellDark: '#9a9486', shellLight: '#ffffff', accent: '#2fa7a0', glow: '#c9fff6' },
];

const KEY = 'decodify.paint.v1';

function load(): number {
  try {
    if (typeof localStorage === 'undefined') return 0;
    return Math.max(
      0,
      PAINTS.findIndex((paint) => paint.id === localStorage.getItem(KEY)),
    );
  } catch {
    return 0;
  }
}

let index = load();

export function paintIndex(): number {
  return index;
}

export function cyclePaint(): Paint {
  index = (index + 1) % PAINTS.length;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, PAINTS[index].id);
  } catch {
    // ignore private-mode quota issues
  }
  return PAINTS[index];
}

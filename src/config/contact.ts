/** Contact details and links shown in the game. Edit them here only. */
export const CONTACT = {
  name: 'Md. Anisur Rahman Zihad',
  role: 'CSE, Jagannath University, Dhaka',
  email: 'b220305012@cse.jnu.ac.bd',
  github: 'https://github.com/zihad501501',
  repo: 'https://github.com/zihad501501/DECODIFY-PRELIMINARY',
  fork: 'https://github.com/zihad501501/DECODIFY-PRELIMINARY/fork',
  play: 'https://zihad501501.github.io/DECODIFY-PRELIMINARY/',
} as const;

/** Open a link in a new tab. Must be called from a click or key press. */
export function openLink(url: string): void {
  if (typeof document === 'undefined') return;
  // A real link click also works inside embedded previews, where window.open may not.
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

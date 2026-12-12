// Shared screen helpers: one full-screen menu panel (#screen) whose buttons
// carry data-act names, and a modal layer (#modal) above it for the economy
// preview's fake ads and purchases.
export const $ = (id: string): HTMLElement => document.getElementById(id)!;

export const screen = $('screen');
export const actions: Record<string, () => void> = {};
let clickHook = (): void => {};
export const onScreenClick = (fn: () => void): void => { clickHook = fn; };

export function showScreen(html: string, acts: Record<string, () => void>): void {
  for (const k of Object.keys(actions)) delete actions[k];
  Object.assign(actions, acts);
  screen.innerHTML = html;
  screen.hidden = false;
  screen.scrollTop = 0;
  $('hud').classList.add('dim');
}
export function hideScreen(): void {
  screen.hidden = true;
  $('hud').classList.remove('dim');
}
screen.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el || el.hasAttribute('disabled')) return;
  clickHook();
  actions[el.dataset.act!]?.();
});
export const btn = (act: string, label: string, cls = '', off = false): string =>
  `<button data-act="${act}" class="${cls}" ${off ? 'disabled' : ''}>${label}</button>`;
export const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// Live tuning panel: one slider + number box per numeric key. Changes apply
// on the next tick; overrides persist in localStorage; "Copy JSON" produces
// the text to paste into sim/data/tuning.json.
export const store = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : fallback;
    } catch { return fallback; }
  },
  set(key: string, value: unknown): void {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
  },
};

export function addSection<T extends Record<string, number>>(
  panel: HTMLElement, title: string, storeKey: string, defaults: T, live: T,
): void {
  const saved = store.get<unknown>(storeKey, {});
  if (typeof saved === 'object' && saved !== null && !Array.isArray(saved)) {
    for (const k of Object.keys(defaults) as Array<keyof T & string>) {
      const value = (saved as Record<string, unknown>)[k];
      if (typeof value !== 'number' || !Number.isFinite(value)) continue;
      const d = defaults[k]!;
      const min = d < 0 ? d * 3 : 0;
      const max = d === 0 ? 10 : d < 0 ? 0 : d * 3;
      live[k] = Math.min(max, Math.max(min, value)) as T[keyof T & string];
    }
  }
  const sec = document.createElement('section');
  const head = document.createElement('h3');
  head.textContent = title;
  sec.appendChild(head);
  const rows: Array<() => void> = [];
  const save = (): void => {
    const diff: Record<string, number> = {};
    for (const k of Object.keys(defaults)) if (live[k] !== defaults[k]) diff[k] = live[k]!;
    store.set(storeKey, diff);
  };
  for (const k of Object.keys(defaults) as Array<keyof T & string>) {
    const d = defaults[k]!;
    const row = document.createElement('label');
    const name = document.createElement('span');
    name.textContent = k;
    const range = document.createElement('input');
    range.type = 'range';
    range.min = String(d < 0 ? d * 3 : 0);
    range.max = String(d === 0 ? 10 : d < 0 ? 0 : d * 3);
    range.step = String(d === 0 ? 0.1 : Math.abs(d) / 100);
    const num = document.createElement('input');
    num.type = 'number';
    num.step = range.step;
    const sync = (): void => {
      range.value = num.value = String(live[k]);
      name.classList.toggle('changed', live[k] !== d);
    };
    const set = (raw: string): void => {
      const x = Number(raw);
      if (!Number.isFinite(x)) return;
      const min = d < 0 ? d * 3 : 0;
      const max = d === 0 ? 10 : d < 0 ? 0 : d * 3;
      (live as Record<string, number>)[k] = Math.min(max, Math.max(min, x));
      sync();
      save();
    };
    range.addEventListener('input', () => set(range.value));
    num.addEventListener('change', () => set(num.value));
    rows.push(sync);
    sync();
    row.append(name, range, num);
    sec.appendChild(row);
  }
  const btn = (label: string, fn: () => void): void => {
    const b = document.createElement('button');
    b.textContent = label;
    b.addEventListener('click', fn);
    sec.appendChild(b);
  };
  btn('Reset', () => { Object.assign(live, defaults); rows.forEach((r) => r()); save(); });
  btn('Copy JSON', () => { void navigator.clipboard?.writeText(JSON.stringify(live, null, 2) + '\n'); });
  panel.appendChild(sec);
}

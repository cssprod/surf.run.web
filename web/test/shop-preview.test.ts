import { expect, it } from 'vitest';
import { CATALOG, defaultSave } from '../../meta/src/index';
import { preview } from '../src/app/shop-preview';

it('has a preview for every shop entry, including locked items', () => {
  const save = defaultSave();
  for (const item of CATALOG) {
    const markup = preview(item, save);
    expect(markup).toMatch(/<(svg|canvas|img) /);
    expect(markup).not.toContain('undefined');
  }
});

it('previews the selected deck on the fish and keeps its swallow tail', () => {
  const save = defaultSave();
  save.cosmetics.deck = 'deck.sunset';
  const markup = preview(CATALOG.find(item => item.id === 'fish')!, save);
  expect(markup).toContain('data-deck="deck.sunset"');
  expect(markup).toContain('data-tail="true"');
});

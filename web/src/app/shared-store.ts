// The one host-specific file: an adapter from the hosting page's shared
// database to the meta-game's four-call SharedStore (docs/economy.md
// section 9). Online ranks are off by default behind a parent gate, and this
// build has no shared database to talk to, so it returns null and the game
// uses the local board (LocalProvider) only. A host that offers one fills in
// the four calls here; nothing else in the game changes.
import type { SharedStore } from '@meta/index';

export function sharedStore(): SharedStore | null {
  return null;
}

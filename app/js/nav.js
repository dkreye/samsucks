// Where selecting things goes. Kept in one place so screens don't import each other.
import * as router from './router.js';
import { DetailScreen } from './screens/detail.js';
import { LibraryScreen } from './screens/library.js';
import { PlayerScreen } from './screens/player.js';
import { SearchScreen } from './screens/search.js';
import { SettingsScreen } from './screens/settings.js';
import { PlaylistsScreen } from './screens/playlists.js';
import { CollectionScreen } from './screens/collection.js';

export function openItem(item) {
  if (item.type === 'clip') { playItem(item); return; }
  if (item.type === 'collection') { router.push(CollectionScreen(item)); return; }
  router.push(DetailScreen(item));
}

export function playItem(item, opts) {
  if (item.type === 'collection') { router.push(CollectionScreen(item, { autoplay: true })); return; }
  if (item.type === 'show' || item.type === 'season') {
    // Play on a show means "the next episode"; the detail screen resolves it.
    router.push(DetailScreen(item, { autoplay: true }));
    return;
  }
  router.push(PlayerScreen(item, opts || {}));
}

export function openLibrary(section) {
  router.push(LibraryScreen(section));
}

export function openSearch() {
  router.push(SearchScreen());
}

export function openPlaylists() {
  router.push(PlaylistsScreen());
}

export function openSettings() {
  router.push(SettingsScreen());
}

// Video playlists: a grid of playlists, and per playlist a grid of its items.
// Play on an item starts the playlist from there (the player queues the rest).
import { GridScreen } from '../ui/grid-screen.js';
import { session } from '../session.js';
import { openItem, playItem } from '../nav.js';
import { error } from '../util/log.js';
import * as router from '../router.js';

export function PlaylistsScreen() {
  const g = GridScreen({
    name: 'playlists', title: 'Playlists', edition: false,
    onSelect: item => router.push(PlaylistScreen(item.playlist)),
    onPlay: item => router.push(PlaylistScreen(item.playlist, { autoplay: true })),
    hintText: 'OK Open  ·  ▶ Play',
  });
  session.server.playlists().then(list => {
    // Tiles show title + year: put the item count where the year goes.
    g.setItems(list.map(p => ({
      ratingKey: p.ratingKey, type: 'playlist', title: p.title,
      thumb: p.thumb || p.composite, year: (p.leafCount || 0) + ' items', playlist: p,
    })), list.length + (list.length === 1 ? ' playlist' : ' playlists'));
  }, e => error('playlists failed', e));
  return g.screen;
}

export function PlaylistScreen(playlist, { autoplay = false } = {}) {
  const play = (index, items) => {
    const it = items[index];
    if (it) playItem(it, { offset: it.viewOffset || 0, queue: items, queueIndex: index });
  };
  const g = GridScreen({
    name: 'playlist', title: playlist.title, edition: true,
    onSelect: item => openItem(item),
    onPlay: (item, index, items) => play(index, items),
    hintText: 'OK Details  ·  ▶ Play from here',
  });
  session.server.playlistItems(playlist.ratingKey).then(list => {
    g.setItems(list, list.length + (list.length === 1 ? ' item' : ' items'));
    if (autoplay) play(0, list);
  }, e => error('playlist items failed', e));
  return g.screen;
}

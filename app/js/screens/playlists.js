// Video playlists: a grid of playlists, and per playlist a grid of its items.
// Play on an item starts the playlist from there (the player queues the rest).
import { h, setText } from '../util/dom.js';
import { Grid } from '../ui/grid.js';
import { useAmbience } from '../ui/backdrop.js';
import { session } from '../session.js';
import { openItem, playItem } from '../nav.js';
import { error } from '../util/log.js';
import { setMeta } from '../util/format.js';
import * as router from '../router.js';

function GridScreen({ name, title, edition, onSelect, onPlay, hintText }) {
  const el = h('div', 'screen library ' + name);
  const ambience = useAmbience();
  const head = h('header', 'lib-head', el);
  h('h1', 'lib-title', head).textContent = title;
  const count = h('div', 'lib-count', head);
  const focusInfo = h('div', 'lib-focus', el);
  const hint = h('div', 'lib-hint', el);
  hint.textContent = hintText || '';
  let items = [];
  let grid = null;
  grid = new Grid({
    top: 200, height: 880, total: 0, edition,
    getItem: i => items[i],
    onFocus: item => {
      if (!item) { setText(focusInfo, ''); return; }
      if (item.playlist) setText(focusInfo, item.title);
      else setMeta(focusInfo, (item.type === 'episode' ? item.grandparentTitle + ' – ' : '') + item.title + '   ', item);
      ambience.set(item.UltraBlurColors);
    },
    onSelect: (item, index) => onSelect(item, index, items),
  });
  el.appendChild(grid.el);

  return {
    setItems(list, countText) {
      items = list;
      setText(count, countText);
      grid.setTotal(list.length);
      grid.focusIndex(0);
    },
    screen: {
      el,
      name,
      onShow() { ambience.restore(); },
      onKey(action) {
        switch (action) {
          case 'left': grid.move(-1, 0); return true;
          case 'right': grid.move(1, 0); return true;
          case 'up': grid.move(0, -1); return true;
          case 'down': grid.move(0, 1); return true;
          case 'enter': grid.select(); return true;
          case 'play': case 'playpause':
            if (grid.current()) onPlay(grid.current(), grid.index, items);
            return true;
        }
        return false;
      },
    },
  };
}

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

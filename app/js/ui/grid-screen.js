// A titled, full-screen poster grid over a fixed list (playlists, a
// playlist's items, a collection's items). OK and Play go to the callbacks.
import { h, setText } from '../util/dom.js';
import { Grid } from './grid.js';
import { useAmbience } from './backdrop.js';
import { setMeta } from '../util/format.js';

export function GridScreen({ name, title, edition, onSelect, onPlay, hintText }) {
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

// A whole library as a virtualized poster grid, loaded page by page.
// Yellow cycles the sort; CH▲/CH▼ jump by letter (title sort) or by page.
// The library's smart collections lead the grid as a block of their own
// (Plex lists manual ones among the items, depending on the library setting).
import { h, setText } from '../util/dom.js';
import { Grid } from '../ui/grid.js';
import { useAmbience } from '../ui/backdrop.js';
import { session } from '../session.js';
import { prefetch } from '../ui/images.js';
import { isFast } from '../input.js';
import { openItem, playItem } from '../nav.js';
import { error } from '../util/log.js';
import { setMeta } from '../util/format.js';
import { isSmartCollection } from '../plex/server.js';

const PAGE = 140;
const SORTS = [
  { id: 'titleSort', label: 'A–Z' },
  { id: 'addedAt:desc', label: 'Recently added' },
  { id: 'originallyAvailableAt:desc', label: 'Release date' },
  { id: 'audienceRating:desc', label: 'Rating' },
];

export function LibraryScreen(section) {
  const el = h('div', 'screen library');
  const ambience = useAmbience();
  const head = h('header', 'lib-head', el);
  h('h1', 'lib-title', head).textContent = section.title;
  const count = h('div', 'lib-count', head);
  const sortEl = h('div', 'lib-sort', head);
  const focusInfo = h('div', 'lib-focus', el);
  const hint = h('div', 'lib-hint', el);
  hint.innerHTML = '<i class="key-yellow"></i> Sort &nbsp;&nbsp; CH ▲▼ Jump';

  let sortIndex = 0;
  let pages = new Map();     // page -> 'loading' | true
  let items = [];
  let letters = [];          // [{ title: 'A', start: 0 }]
  let generation = 0;
  let smart = [];            // smart collections in front of the items
  let libTotal = 0;
  let off = 0;               // index of the first item: smart block in whole rows

  const type = section.type === 'show' ? 2 : 1;

  const grid = new Grid({
    top: 200, height: 880, total: 0, edition: type === 1,
    getItem: i => (i < smart.length ? smart[i] : items[i - off]),
    onFocus: (item, index) => {
      // Warm posters for the row just past the recycled pool.
      if (!isFast()) {
        const start = (Math.floor(index / grid.cols) + grid.poolRows - 1) * grid.cols;
        for (let i = start; i < start + grid.cols; i++) {
          const it = grid.getItem(i);
          if (it) prefetch(session.server.image(it.thumb, 216, 324));
        }
      }
      if (!item) { setText(focusInfo, ''); return; }
      setMeta(focusInfo, item.title + '   ', item);
      ambience.set(item.UltraBlurColors);
    },
    onSelect: item => openItem(item),
    onNeed: (start, end) => {
      // (Runs inside the Grid constructor too, before `grid` exists.)
      start = Math.max(0, start - off);
      end = Math.max(0, end - off);
      for (let p = Math.floor(start / PAGE); p <= Math.floor(end / PAGE); p++) loadPage(p);
    },
  });
  el.appendChild(grid.el);

  async function loadPage(p) {
    if (pages.has(p)) return;
    if (libTotal && p * PAGE >= libTotal) return;
    pages.set(p, 'loading');
    const gen = generation;
    try {
      const res = await session.server.items(section.key, p * PAGE, PAGE, { sort: SORTS[sortIndex].id, type });
      if (gen !== generation) return;
      res.items.forEach((it, i) => { items[p * PAGE + i] = it; });
      pages.set(p, true);
      if (libTotal !== res.total) {
        libTotal = res.total;
        grid.setTotal(off + res.total);
        showCount();
      } else {
        grid.refresh();
      }
      if (p === 0 && grid.current()) grid.onFocus(grid.current());
    } catch (e) {
      pages.delete(p);
      error('library page failed', section.title, p, e);
    }
  }

  async function loadLetters() {
    letters = [];
    if (SORTS[sortIndex].id !== 'titleSort') return;
    try {
      const mc = await session.server.get('/library/sections/' + section.key + '/firstCharacter', { type });
      let start = 0;
      letters = (mc.Directory || []).map(d => {
        const l = { title: d.title, start };
        start += d.size;
        return l;
      });
    } catch (e) { /* letter jump just won't work */ }
  }

  function showCount() {
    // In display order: the smart collections lead the grid.
    setText(count, (smart.length ? smart.length + ' smart collection' + (smart.length === 1 ? '' : 's') + '  ·  ' : '')
      + libTotal + (section.type === 'show' ? ' shows' : ' movies'));
  }

  function reload() {
    generation++;
    pages = new Map();
    items = [];
    libTotal = 0;
    setText(sortEl, 'Sorted by ' + SORTS[sortIndex].label);
    grid.lead = smart.length;
    off = grid.leadSlots;
    grid.total = off;
    grid.index = 0;
    grid.refresh();
    if (smart.length) { showCount(); grid.onFocus(grid.current(), 0); }
    loadPage(0);
    loadLetters();
  }
  // Smart collections first (cached, quick), so the grid doesn't shift later.
  session.server.sectionCollections(section.key)
    .then(list => list.filter(c => isSmartCollection(c) && (!c.subtype || c.subtype === section.type)), () => [])
    .then(list => { smart = list; reload(); });

  function jump(dir) {
    if (letters.length) {
      const i = grid.index;
      let li = letters.findIndex((l, k) => i - off >= l.start && (k === letters.length - 1 || i - off < letters[k + 1].start));
      li = Math.max(0, Math.min(letters.length - 1, li + dir));
      grid.focusIndex(letters[li].start + off);
      setText(focusInfo, letters[li].title);
    } else {
      grid.focusIndex(grid.index + dir * grid.cols * 3);
    }
  }

  return {
    el,
    name: 'library',
    onShow() { ambience.restore(); },
    onKey(action) {
      switch (action) {
        case 'left': grid.move(-1, 0); return true;
        case 'right': grid.move(1, 0); return true;
        case 'up': grid.move(0, -1); return true;
        case 'down': grid.move(0, 1); return true;
        case 'pageup': jump(-1); return true;
        case 'pagedown': jump(1); return true;
        case 'enter': grid.select(); return true;
        case 'play': case 'playpause': if (grid.current()) playItem(grid.current()); return true;
        case 'yellow': sortIndex = (sortIndex + 1) % SORTS.length; reload(); return true;
        case 'back':
          if (grid.index > grid.cols * 2) { grid.focusIndex(0); return true; }
          return false;
      }
      return false;
    },
  };
}

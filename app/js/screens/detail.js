// Detail page for a movie, show, season (opens its show) or episode.
import { h, setText, setTransform, toggleClass } from '../util/dom.js';
import { useAmbience, HeroArt } from '../ui/backdrop.js';
import { Row } from '../ui/row.js';
import { session } from '../session.js';
import { setMeta, clock, episodeLabel, duration } from '../util/format.js';
import { clearLogo } from './home.js';
import * as icons from '../ui/icons.js';
import * as router from '../router.js';
import { playItem } from '../nav.js';
import { error } from '../util/log.js';
import { playTheme, stopTheme } from '../ui/theme-music.js';
import { PersonScreen } from './person.js';

const SHIFT = 400; // how far the body slides up to reveal seasons/episodes

export function DetailScreen(initial, { autoplay = false } = {}) {
  const el = h('div', 'screen detail');
  const ambience = useAmbience(initial.UltraBlurColors);
  const art = new HeroArt(el, 'hero-art detail-art');
  const body = h('div', 'detail-body', el);
  const logo = h('img', 'detail-logo', body);
  const title = h('h1', 'detail-title', body);
  const sub = h('div', 'detail-sub', body);
  const meta = h('div', 'detail-meta', body);
  const tags = h('div', 'detail-tags', body);
  const summary = h('p', 'detail-summary', body);
  const buttonsEl = h('div', 'detail-buttons', body);
  const seasonsEl = h('div', 'detail-seasons', body);
  const episodesWrap = h('div', 'detail-episodes', body);
  const editionsWrap = h('div', 'detail-editions', body);
  const collectionsWrap = h('div', 'detail-collections', body);
  // Cover at the top right of the header; moves with the body.
  const poster = h('img', 'detail-poster', body);
  // Full summary when the 4-line one is cut off: ▲ from the buttons, OK.
  const overlay = h('div', 'summary-overlay', el);
  const overlayBox = h('div', 'summary-box', overlay);
  const overlayTitle = h('div', 'summary-box-title', overlayBox);
  const overlayText = h('div', 'summary-box-text', overlayBox);
  let summaryClipped = false;
  let overlayOpen = false;

  let item = initial;
  let buttons = [];
  let buttonIndex = 0;
  let seasons = [];
  let seasonIndex = 0;
  let episodes = null;
  let editions = null; // Row of the movie's editions, when it has more than one
  let collections = []; // cast, crew, then one Row per manual collection containing the movie
  let collIndex = 0;    // which collection row has focus when zone === 'coll'
  let zone = 'buttons';
  let alive = true;
  let shown = false;
  let themeStarted = false; // theme music only on the first load, not on returns

  const isShowLike = () => item.type === 'show';

  function renderHeader() {
    const server = session.server;
    const logoPath = clearLogo(item);
    const showTitle = item.type === 'episode' ? item.grandparentTitle : item.title;
    if (logoPath) {
      logo.src = server.image(logoPath, 720, 240, { format: 'png' });
      logo.style.display = '';
      title.style.display = 'none';
    } else {
      logo.style.display = 'none';
      title.style.display = '';
      setText(title, showTitle);
    }
    setText(sub, item.type === 'episode' ? episodeLabel(item) + '   ' + item.title : (item.tagline || ''));
    setMeta(meta, '', item);
    const genres = (item.Genre || []).slice(0, 3).map(g => g.tag);
    const people = (item.Director || []).slice(0, 1).map(d => 'Directed by ' + d.tag)
      .concat((item.Role || []).length ? ['Starring ' + item.Role.slice(0, 3).map(r => r.tag).join(', ')] : []);
    setText(tags, genres.concat(people).join('   ·   '));
    setText(summary, item.summary || '');
    summaryClipped = summary.scrollHeight > summary.clientHeight + 2;
    if (!summaryClipped && zone === 'summary') zone = 'buttons';
    const posterPath = item.type === 'episode' ? (item.grandparentThumb || item.thumb) : item.thumb;
    if (posterPath) {
      poster.src = server.image(posterPath, 450, 675);
      poster.style.display = '';
    } else {
      poster.style.display = 'none';
    }
    ambience.set(item.UltraBlurColors);
    const artPath = item.type === 'episode' ? (item.grandparentArt || item.art) : item.art;
    art.set(server.image(artPath, 1920, 1080));
  }

  function target() {
    // What Play acts on: the item itself, or for a show the next episode.
    if (!isShowLike()) return item;
    if (item.onDeck) return item.onDeck;
    if (!episodes) return null;
    const eps = episodes.items;
    return eps.find(e => e.viewOffset) || eps.find(e => !e.viewCount) || eps[0] || null;
  }

  function renderButtons() {
    buttonsEl.innerHTML = '';
    buttons = [];
    const t = target();
    const add = (icon, label, run) => {
      const b = h('div', 'btn', buttonsEl);
      b.innerHTML = icon;
      h('span', '', b).textContent = label;
      buttons.push({ el: b, run });
    };
    if (t) {
      const prefix = isShowLike() ? episodeLabel(t) + '  ' : '';
      if (t.viewOffset) {
        add(icons.play, prefix + 'Resume ' + clock(t.viewOffset), () => playItem(t, { offset: t.viewOffset }));
        add(icons.restart, 'From the start', () => playItem(t, { offset: 0 }));
      } else {
        add(icons.play, isShowLike() ? 'Play ' + prefix : 'Play', () => playItem(t, { offset: 0 }));
      }
    }
    const watched = isShowLike() ? item.viewedLeafCount >= item.leafCount : !!item.viewCount;
    add(watched ? icons.check : icons.uncheck, watched ? 'Watched' : 'Mark watched', toggleWatched);
    if (item.type === 'episode' && item.grandparentRatingKey) {
      add(icons.tv, 'Go to show', () => router.push(DetailScreen({ ratingKey: item.grandparentRatingKey, type: 'show', title: item.grandparentTitle })));
    }
    buttonIndex = Math.min(buttonIndex, buttons.length - 1);
    renderFocus();
  }

  function renderSeasons() {
    seasonsEl.innerHTML = '';
    seasons.forEach(s => { s.el = h('div', 'pill', seasonsEl); s.el.textContent = s.title; });
    renderFocus();
  }

  function renderFocus() {
    buttons.forEach((b, i) => toggleClass(b.el, 'focus', zone === 'buttons' && i === buttonIndex));
    seasons.forEach((s, i) => {
      toggleClass(s.el, 'focus', zone === 'seasons' && i === seasonIndex);
      toggleClass(s.el, 'current', i === seasonIndex);
    });
    if (episodes) episodes.row.setActive(zone === 'episodes');
    if (editions) editions.setActive(zone === 'editions');
    collections.forEach((r, i) => r.setActive(zone === 'coll' && i === collIndex));
    toggleClass(summary, 'focus', zone === 'summary');
    const top = zone === 'buttons' || zone === 'summary';
    let shift = top ? 0 : SHIFT;
    // Collection rows sit at the bottom: slide them up to where the editions row lands.
    if (zone === 'coll') shift = Math.max(SHIFT, collectionsWrap.offsetTop + collections[collIndex].el.offsetTop - 160);
    setTransform(body, 'translateY(' + (-shift) + 'px)');
    toggleClass(el, 'shifted', !top);
  }

  async function loadEpisodes(season) {
    const kids = await session.server.children(season.ratingKey);
    if (!alive) return;
    if (!episodes) {
      const row = new Row({
        kind: 'episode', caption: true, items: kids,
        onSelect: ep => playItem(ep, { offset: ep.viewOffset || 0 }),
      });
      episodesWrap.appendChild(row.el);
      episodes = { row, items: kids };
    } else {
      episodes.items = kids;
      episodes.row.setItems(kids);
    }
    // Land on the first unwatched episode.
    const next = kids.findIndex(k => !k.viewCount || k.viewOffset);
    episodes.row.focusIndex(next >= 0 ? next : 0);
    renderFocus();
  }

  // Resolves to the ratingKeys shown in the editions row ([] when there is none).
  async function loadEditions() {
    let list = await session.server.editions(item);
    if (!alive) return [];
    if (list.length < 2) {
      if (editions) { editionsWrap.innerHTML = ''; editions = null; }
      return [];
    }
    // Standard (no edition) first, the rest in server order.
    // (explicit order: Chromium 69's sort isn't stable)
    list = list.filter(m => !m.editionTitle).concat(list.filter(m => m.editionTitle));
    // Tiles show title + year; show the edition and runtime there instead.
    const tiles = list.map(m => Object.assign({}, m, {
      title: m.editionTitle || '<Standard>',
      year: m.duration ? duration(m.duration) : '',
      movie: m,
    }));
    if (!editions) {
      editions = new Row({
        title: 'Editions', kind: 'poster', caption: true, items: tiles,
        onSelect: t => {
          if (t.ratingKey === item.ratingKey) { zone = 'buttons'; renderFocus(); return; }
          router.replace(DetailScreen(t.movie));
        },
      });
      editionsWrap.appendChild(editions.el);
    } else {
      editions.setItems(tiles);
    }
    editions.focusIndex(Math.max(0, tiles.findIndex(t => t.ratingKey === item.ratingKey)));
    renderFocus();
    return list.map(m => m.ratingKey);
  }

  // Cast (Role) and crew (Director, Writer, Producer; one tile per person,
  // jobs joined) of the item as person tiles.
  function peopleRows() {
    const tile = (t, role, fields) => ({
      type: 'person', ratingKey: 'person:' + (t.id || t.tag), title: t.tag, thumb: t.thumb,
      role, personId: t.id, fields,
    });
    const cast = (item.Role || []).map(r => tile(r, r.role || '', ['actor']));
    const crew = [];
    const byKey = {};
    [['Director', 'Director', 'director'], ['Writer', 'Writer', 'writer'], ['Producer', 'Producer', 'producer']].forEach(([key, job, field]) => {
      (item[key] || []).forEach(t => {
        const k = t.id || t.tag;
        if (byKey[k]) { byKey[k].role += ', ' + job; byKey[k].fields.push(field); return; }
        byKey[k] = tile(t, job, [field]);
        crew.push(byKey[k]);
      });
    });
    return [{ title: 'Cast', items: cast }, { title: 'Crew', items: crew }].filter(r => r.items.length);
  }

  // Cast and crew first (right away, from the metadata), then the collections.
  async function loadCollections(editionKeysP) {
    collectionsWrap.innerHTML = '';
    collections = peopleRows().map(p => {
      const row = new Row({
        title: p.title, kind: 'poster', caption: true, items: p.items,
        onSelect: m => { if (m.personId) router.push(PersonScreen(m)); },
      });
      collectionsWrap.appendChild(row.el);
      return row;
    });
    renderFocus();
    const groups = await session.server.collections(item).catch(e => { error('collections failed', e); return []; });
    const editionKeys = await editionKeysP;
    if (!alive) return;
    // A collection holding nothing but this item is skipped (its namesakes still show).
    const onlyThis = c => c.items.length === 1 && c.items[0].ratingKey === item.ratingKey;
    // Same as the editions row: skip it too.
    const sameAsEditions = c => editionKeys.length > 0 && c.items.length === editionKeys.length
      && c.items.every(m => editionKeys.indexOf(m.ratingKey) !== -1);
    // Every heading names its library: "Title <Library>".
    const heading = c => (c.section ? c.title + ' <' + c.section + '>' : c.title);
    const byName = (a, b) => a.toLowerCase().localeCompare(b.toLowerCase());
    // The current library's collections, smallest first; equal size: smaller
    // namesakes in the other libraries (together) first, then the longer (more
    // specific) name, then by name. Each is followed by its namesakes from the
    // other libraries by library name.
    const others = g => g.slice(1).reduce((n, c) => n + c.items.length, 0);
    const sorted = groups.slice().sort((a, b) => a[0].items.length - b[0].items.length || others(a) - others(b)
      || b[0].title.length - a[0].title.length || byName(a[0].title, b[0].title));
    const rows = [].concat.apply([], sorted.map(g => (onlyThis(g[0]) || sameAsEditions(g[0]) ? [] : [g[0]])
      .concat(g.slice(1).sort((a, b) => byName(a.section, b.section)))))
      .filter(c => c.items.length)
      .map(c => ({ title: heading(c), items: c.items }));
    rows.forEach(c => {
      const row = new Row({
        title: c.title, kind: 'poster', caption: true, edition: true, items: c.items,
        onSelect: m => {
          if (m.ratingKey === item.ratingKey) { zone = 'buttons'; renderFocus(); return; }
          router.push(DetailScreen(m));
        },
      });
      collectionsWrap.appendChild(row.el);
      row.focusIndex(Math.max(0, c.items.findIndex(m => m.ratingKey === item.ratingKey)));
      collections.push(row);
    });
    renderFocus();
  }

  async function load() {
    try {
      let key = item.ratingKey;
      let preferSeason = null;
      if (item.type === 'season') { preferSeason = item.ratingKey; key = item.parentRatingKey; }
      const full = await session.server.metadata(key);
      if (!alive || !full) return;
      item = full;
      renderHeader();
      // Theme music: the movie's or the show's (a season opens its show here).
      const theme = item.theme || item.parentTheme || item.grandparentTheme;
      if (!themeStarted && theme && router.top() === screen) {
        themeStarted = true;
        playTheme(session.server.url(theme));
      }
      if (isShowLike()) {
        seasons = (await session.server.children(item.ratingKey)).filter(s => s.type === 'season');
        if (!alive) return;
        const deckSeason = item.onDeck ? seasons.findIndex(s => s.ratingKey === item.onDeck.parentRatingKey) : -1;
        const pref = preferSeason ? seasons.findIndex(s => s.ratingKey === preferSeason) : -1;
        seasonIndex = pref >= 0 ? pref : (deckSeason >= 0 ? deckSeason : 0);
        renderSeasons();
        if (seasons[seasonIndex]) await loadEpisodes(seasons[seasonIndex]);
      }
      // Collections wait for the editions so a duplicate of that row can be dropped
      // (cast and crew don't).
      const editionKeys = item.type === 'movie'
        ? loadEditions().catch(e => { error('editions failed', e); return []; })
        : Promise.resolve([]);
      // Episodes too: no collections, but cast and crew.
      if (item.type === 'movie' || item.type === 'show' || item.type === 'episode') {
        loadCollections(editionKeys).catch(e => error('collections failed', e));
      }
      renderButtons();
      if (autoplay) {
        autoplay = false;
        const t = target();
        if (t) playItem(t, { offset: t.viewOffset || 0 });
      }
    } catch (e) {
      error('detail load failed', e);
      setText(summary, 'Couldn\'t load details.');
    }
  }

  async function toggleWatched() {
    const server = session.server;
    const watched = isShowLike() ? item.viewedLeafCount >= item.leafCount : !!item.viewCount;
    try {
      if (watched) await server.unscrobble(item.ratingKey);
      else await server.scrobble(item.ratingKey);
      server.invalidate();
      await load();
    } catch (e) {
      error('toggle watched failed', e);
    }
  }

  if (item.title) renderHeader();
  renderButtons();
  load();

  function setOverlay(open) {
    overlayOpen = open;
    if (open) {
      setText(overlayTitle, item.type === 'episode' ? item.grandparentTitle + '  ·  ' + item.title : item.title);
      setText(overlayText, item.summary || '');
      overlayText.scrollTop = 0;
    }
    toggleClass(overlay, 'open', open);
  }

  function moveZone(dir) {
    const order = summaryClipped ? ['summary', 'buttons'] : ['buttons'];
    if (seasons.length > 1) order.push('seasons');
    if (episodes) order.push('episodes');
    if (editions) order.push('editions');
    collections.forEach((r, i) => order.push('coll:' + i));
    const i = order.indexOf(zone === 'coll' ? 'coll:' + collIndex : zone) + dir;
    if (i < 0 || i >= order.length) return;
    const next = order[i].split(':');
    zone = next[0];
    if (next[1] !== undefined) collIndex = +next[1];
    renderFocus();
  }

  const screen = {
    el,
    name: 'detail',
    onHide() { stopTheme(); },
    onShow() {
      ambience.restore();
      // Back from the player: refresh resume points and watched state.
      if (shown) {
        session.server.invalidate();
        load();
      }
      shown = true;
    },
    onKey(action) {
      if (overlayOpen) {
        if (action === 'up' || action === 'down') {
          overlayText.scrollTop += (action === 'down' ? 1 : -1) * 156;
        } else if (action === 'back' || action === 'enter') {
          setOverlay(false);
        }
        return true;
      }
      if (zone === 'summary' && action === 'enter') { setOverlay(true); return true; }
      if (action === 'up') { moveZone(-1); return true; }
      if (action === 'down') { moveZone(1); return true; }
      if (action === 'play' || action === 'playpause') {
        // A show in a collection row: open it (Play needs an episode).
        if (zone === 'coll' && collections[collIndex].current().type === 'person') return true;
        if (zone === 'coll' && collections[collIndex].current().type !== 'movie') { collections[collIndex].select(); return true; }
        const t = zone === 'episodes' ? episodes.row.current()
          : zone === 'editions' ? editions.current().movie
          : zone === 'coll' ? collections[collIndex].current() : target();
        if (t) playItem(t, { offset: t.viewOffset || 0 });
        return true;
      }
      if (zone === 'buttons') {
        if (action === 'left') { buttonIndex = Math.max(0, buttonIndex - 1); renderFocus(); return true; }
        if (action === 'right') { buttonIndex = Math.min(buttons.length - 1, buttonIndex + 1); renderFocus(); return true; }
        if (action === 'enter' && buttons[buttonIndex]) { buttons[buttonIndex].run(); return true; }
      } else if (zone === 'seasons') {
        if (action === 'left' || action === 'right') {
          const next = seasonIndex + (action === 'right' ? 1 : -1);
          if (next >= 0 && next < seasons.length) {
            seasonIndex = next;
            renderFocus();
            loadEpisodes(seasons[seasonIndex]).catch(e => error('episodes failed', e));
          }
          return true;
        }
        if (action === 'enter') { moveZone(1); return true; }
      } else if (zone === 'episodes') {
        if (action === 'left') { episodes.row.move(-1); return true; }
        if (action === 'right') { episodes.row.move(1); return true; }
        if (action === 'enter') { episodes.row.select(); return true; }
        if (action === 'info') { router.push(DetailScreen(episodes.row.current())); return true; }
      } else if (zone === 'editions') {
        if (action === 'left') { editions.move(-1); return true; }
        if (action === 'right') { editions.move(1); return true; }
        if (action === 'enter') { editions.select(); return true; }
      } else if (zone === 'coll') {
        const row = collections[collIndex];
        if (action === 'left') { row.move(-1); return true; }
        if (action === 'right') { row.move(1); return true; }
        if (action === 'enter') { row.select(); return true; }
      }
      if (action === 'back' && zone !== 'buttons') { zone = 'buttons'; renderFocus(); return true; }
      return false;
    },
    destroy() { alive = false; },
  };
  return screen;
}

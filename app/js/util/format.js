export function duration(ms) {
  if (!ms) return '';
  const min = Math.round(ms / 60000);
  if (min < 60) return min + 'm';
  return Math.floor(min / 60) + 'h ' + (min % 60) + 'm';
}

export function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const pad = n => (n < 10 ? '0' : '') + n;
  return (hh ? hh + ':' + pad(mm) : mm) + ':' + pad(ss);
}

export function episodeLabel(item) {
  if (item.type !== 'episode') return '';
  return 'S' + (item.parentIndex || 0) + ' · E' + (item.index || 0);
}

// "12 items" for a collection, '' when the server didn't count.
export function collectionCount(item) {
  const n = item.childCount;
  return n == null ? '' : n + (Number(n) === 1 ? ' item' : ' items');
}

// The line under a title: "Director's Cut · 2019 · PG-13 · 2h 4m" style.
export function metaLine(item) {
  const parts = [];
  if (item.editionTitle) parts.push(item.editionTitle);
  if (item.type === 'episode') {
    parts.push(episodeLabel(item));
    if (item.originallyAvailableAt) parts.push(item.originallyAvailableAt.slice(0, 4));
  } else if (item.year) {
    parts.push(item.year);
  }
  if (item.contentRating) parts.push(item.contentRating);
  if (item.type === 'collection') { if (item.childCount != null) parts.push(collectionCount(item)); }
  else if (item.type === 'show' && item.childCount) parts.push(item.childCount + (item.childCount === 1 ? ' season' : ' seasons'));
  else if (item.duration) parts.push(duration(item.duration));
  if (item.audienceRating) parts.push('★ ' + Number(item.audienceRating).toFixed(1));
  return parts.join('  ·  ');
}

// metaLine() into `el`, prefixed with `prefix`, with the edition set in bold.
export function setMeta(el, prefix, item) {
  const line = metaLine(item);
  const ed = item.editionTitle;
  const key = prefix + '\u0000' + line;
  // el._text is setText()'s cache; null marks that we wrote last.
  if (el._text === null && el._meta === key) return;
  el._text = null;
  el._meta = key;
  const i = ed ? line.indexOf(ed) : -1;
  if (i < 0) { el.textContent = prefix + line; return; }
  el.textContent = prefix + line.slice(0, i);
  const b = document.createElement('b');
  b.className = 'edition';
  b.textContent = ed;
  el.appendChild(b);
  el.appendChild(document.createTextNode(line.slice(i + ed.length)));
}

export function progress(item) {
  if (!item.viewOffset || !item.duration) return 0;
  return Math.min(1, item.viewOffset / item.duration);
}

export function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

// One collection (manual or smart) as a grid of its items, in the
// collection's own order. Play on an item plays the collection from there.
import { GridScreen } from '../ui/grid-screen.js';
import { session } from '../session.js';
import { openItem, playItem } from '../nav.js';
import { error } from '../util/log.js';

export function CollectionScreen(collection, { autoplay = false } = {}) {
  const play = (index, items) => {
    const it = items[index];
    if (!it) return;
    // Shows resolve their next episode on the detail screen; no queue.
    if (it.type === 'show') playItem(it);
    else playItem(it, { offset: it.viewOffset || 0, queue: items, queueIndex: index });
  };
  const g = GridScreen({
    name: 'collection', title: collection.title, edition: collection.subtype !== 'show',
    onSelect: item => openItem(item),
    onPlay: (item, index, items) => play(index, items),
    hintText: 'OK Details  ·  ▶ Play from here',
  });
  session.server.collectionItems(collection.ratingKey).then(list => {
    g.setItems(list, list.length + (list.length === 1 ? ' item' : ' items'));
    if (autoplay) play(0, list);
  }, e => error('collection items failed', e));
  return g.screen;
}

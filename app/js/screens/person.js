// A person's titles (from a cast or crew tile) as a grid, newest first.
import { GridScreen } from '../ui/grid-screen.js';
import { session } from '../session.js';
import { openItem, playItem } from '../nav.js';
import { error } from '../util/log.js';

export function PersonScreen(person) {
  const g = GridScreen({
    name: 'person', title: person.title, edition: true,
    onSelect: item => openItem(item),
    // Shows resolve their next episode on the detail screen.
    onPlay: item => (item.type === 'show' ? playItem(item) : playItem(item, { offset: item.viewOffset || 0 })),
    hintText: 'OK Details  ·  ▶ Play',
  });
  session.server.personMedia(person.personId, person.fields).then(
    list => g.setItems(list, list.length + (list.length === 1 ? ' title' : ' titles')),
    e => error('person media failed', e),
  );
  return g.screen;
}

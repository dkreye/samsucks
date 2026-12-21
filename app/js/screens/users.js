// "Who's watching?": pick a Plex Home user (with PIN if protected) on every start.
import { h, setText } from '../util/dom.js';
import { getHomeUsers, switchHomeUser } from '../plex/auth.js';
import { session, accountToken, switchUser, reconnect } from '../session.js';
import { error, log } from '../util/log.js';
import { useAmbience } from '../ui/backdrop.js';

const PIN_LEN = 4;

export function UserPicker({ onDone }) {
  const el = h('div', 'screen picker users');
  const ambience = useAmbience();
  const title = h('h1', 'picker-title', el);
  title.textContent = 'Who\'s watching?';
  const list = h('div', 'picker-list', el);
  const pinBox = h('div', 'pin hidden', el);
  const pinLabel = h('div', 'pin-label', pinBox);
  const pinRow = h('div', 'pin-row', pinBox);
  const slots = [];
  for (let i = 0; i < PIN_LEN; i++) slots.push(h('div', 'pin-digit', pinRow));
  h('div', 'pin-hint', pinBox).textContent = '▲▼ change digit  ·  ◀▶ move  ·  OK confirm  ·  Back cancel';
  const status = h('div', 'login-status', el);

  let users = [];
  let buttons = [];
  let index = 0;
  let busy = true;
  let alive = true;
  let pin = null; // { digits: number[], pos } while entering a PIN

  const renderList = () => buttons.forEach((b, i) => b.classList.toggle('focus', i === index));
  const renderPin = () => slots.forEach((s, i) => {
    setText(s, pin.digits[i] === null ? '' : (i === pin.pos ? String(pin.digits[i]) : '•'));
    s.classList.toggle('focus', i === pin.pos);
  });

  async function load() {
    try {
      users = await getHomeUsers(accountToken());
    } catch (e) {
      error('home users failed', e);
      users = [];
    }
    if (!alive) return;
    // No Plex Home (or plex.tv unreachable): carry on as before.
    if (users.length <= 1) { onDone(); return; }
    // Last used user first, main account last (unless it was the last used).
    const current = session.user && session.user.uuid;
    const rank = u => (u.uuid === current ? 0 : u.admin ? 2 : 1);
    users = users.map((u, i) => [u, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(p => p[0]);
    buttons = users.map((u, i) => {
      const b = h('div', 'btn btn-wide user-btn', list);
      const av = h('div', 'user-avatar', b);
      av.textContent = (u.title || '?').charAt(0).toUpperCase();
      if (u.thumb) {
        const img = h('img', '', av);
        img.onerror = () => av.removeChild(img);
        img.src = u.thumb;
      }
      const text = h('div', 'user-text', b);
      h('span', '', text).textContent = u.title;
      const tags = [];
      if (u.admin) tags.push('Admin');
      else if (u.restricted) tags.push('Managed');
      if (u.protected) tags.push('PIN');
      h('small', '', text).textContent = tags.join(' · ');
      if (u.uuid === current) index = i;
      return b;
    });
    busy = false;
    renderList();
  }

  function openPin() {
    pin = { digits: new Array(PIN_LEN).fill(null), pos: 0 };
    pin.digits[0] = 0;
    setText(pinLabel, 'PIN for ' + users[index].title);
    list.classList.add('hidden');
    pinBox.classList.remove('hidden');
    setText(status, '');
    renderPin();
  }

  function closePin() {
    pin = null;
    pinBox.classList.add('hidden');
    list.classList.remove('hidden');
    renderList();
  }

  async function choose(code) {
    const u = users[index];
    busy = true;
    setText(status, 'Switching to ' + u.title + '…');
    try {
      const token = await switchHomeUser(accountToken(), u, code);
      switchUser(token, u);
      log('switched to', u.title);
      setText(status, 'Connecting…');
      await reconnect();
      if (alive) onDone();
    } catch (e) {
      busy = false;
      if (e.status === 401 || e.status === 403 || e.status === 422) {
        setText(status, 'Wrong PIN.');
        if (pin) { pin.digits.fill(null); pin.digits[0] = 0; pin.pos = 0; renderPin(); }
        return;
      }
      error('switch user failed', e);
      setText(status, e.message);
    }
  }

  function pinKey(action) {
    const d = /^d(\d)$/.exec(action);
    if (d) {
      pin.digits[pin.pos] = +d[1];
      if (pin.pos < PIN_LEN - 1) { pin.pos++; if (pin.digits[pin.pos] === null) pin.digits[pin.pos] = 0; renderPin(); return; }
      renderPin();
      choose(pin.digits.join(''));
      return;
    }
    if (action === 'up' || action === 'down') {
      const v = pin.digits[pin.pos] || 0;
      pin.digits[pin.pos] = (v + (action === 'up' ? 1 : 9)) % 10;
    } else if (action === 'right' && pin.pos < PIN_LEN - 1) {
      pin.pos++;
      if (pin.digits[pin.pos] === null) pin.digits[pin.pos] = 0;
    } else if (action === 'left' && pin.pos > 0) {
      pin.pos--;
    } else if (action === 'enter') {
      if (pin.digits.indexOf(null) === -1) choose(pin.digits.join(''));
      else { pin.pos = pin.digits.indexOf(null); pin.digits[pin.pos] = 0; }
    } else if (action === 'back') {
      closePin();
      return;
    }
    renderPin();
  }

  setText(status, 'Loading users…');
  load().then(() => { if (!busy) setText(status, ''); });

  return {
    el,
    name: 'users',
    onShow() { ambience.restore(); },
    onKey(action) {
      if (busy) return action !== 'back';
      if (pin) { pinKey(action); return true; }
      if (action === 'up' || action === 'down') {
        index = Math.max(0, Math.min(users.length - 1, index + (action === 'down' ? 1 : -1)));
        renderList();
        return true;
      }
      if (action === 'enter') {
        if (users[index].protected) openPin();
        else choose();
        return true;
      }
      return false;
    },
    destroy() { alive = false; },
  };
}

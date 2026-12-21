// Theme music of the detail screen: one <audio>, quiet, faded out a moment
// after the screen hides, so a detail opened on top with the same theme
// keeps it going. The player stops it at once (it must not share the
// audio output with AVPlay). On/off and volume persist per device.
import * as store from '../util/store.js';

const HAND_OVER_MS = 1200;
const FADE_MS = 800;
const VOLUMES = [0, 0.15, 0.3, 0.5, 0.75, 1];

let audio = null;
let currentUrl = null;
let stopTimer = null;
let fadeTimer = null;

export function themeVolume() {
  const v = Number(store.get('themeVolume', 0.3));
  return VOLUMES.indexOf(v) >= 0 ? v : 0.3;
}

// Cycles Off → 15 → 30 → 50 → 75 → 100 %.
export function cycleThemeVolume() {
  const next = VOLUMES[(VOLUMES.indexOf(themeVolume()) + 1) % VOLUMES.length];
  store.set('themeVolume', next);
  if (!next) stopThemeNow();
  else if (audio) audio.volume = next;
  return next;
}

export function playTheme(url) {
  const volume = themeVolume();
  if (!url || !volume) return;
  clearTimeout(stopTimer);
  stopTimer = null;
  if (audio && url === currentUrl) return;
  stopThemeNow();
  currentUrl = url;
  audio = new Audio(url);
  audio.volume = volume;
  audio.onended = audio.onerror = () => stopThemeNow();
  const started = audio.play();
  if (started && started.catch) started.catch(() => stopThemeNow());
}

export function stopTheme() {
  if (!audio) return;
  clearTimeout(stopTimer);
  stopTimer = setTimeout(fadeOut, HAND_OVER_MS);
}

export function stopThemeNow() {
  clearTimeout(stopTimer);
  clearInterval(fadeTimer);
  stopTimer = fadeTimer = null;
  if (audio) {
    audio.onended = audio.onerror = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }
  audio = null;
  currentUrl = null;
}

function fadeOut() {
  const a = audio;
  if (!a) return;
  const steps = 10;
  const step = a.volume / steps;
  let n = 0;
  clearInterval(fadeTimer);
  fadeTimer = setInterval(() => {
    if (a !== audio) { clearInterval(fadeTimer); return; }
    n++;
    if (n >= steps) { stopThemeNow(); return; }
    a.volume = Math.max(0, a.volume - step);
  }, FADE_MS / steps);
}

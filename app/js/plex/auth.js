// plex.tv sign-in (PIN / plex.tv/link) and server discovery.
import { request, clientId, PRODUCT, query } from './client.js';
import { log, warn } from '../util/log.js';

const TV = 'https://plex.tv/api/v2';

export async function createPin() {
  // Non-strong PINs are the 4-character codes plex.tv/link accepts.
  return request(TV + '/pins', { method: 'POST', params: { strong: 'false' } });
}

export async function checkPin(id) {
  const pin = await request(TV + '/pins/' + id);
  return pin.authToken || null;
}

// Link that signs this device in from a phone, encoded in the login QR code.
export function authAppUrl(code) {
  return 'https://app.plex.tv/auth#?' + query({
    clientID: clientId,
    code,
    'context[device][product]': PRODUCT,
  });
}

export async function getUser(token) {
  return request(TV + '/user', { token });
}

export async function getServers(token) {
  const resources = await request(TV + '/resources', {
    token, params: { includeHttps: 1, includeRelay: 1, includeIPv6: 0 },
  });
  return resources.filter(r => (r.provides || '').indexOf('server') !== -1);
}

function probe(uri, token, timeout) {
  const started = Date.now();
  return request(uri + '/identity', { token, timeout }).then(() => ({ uri, ms: Date.now() - started }));
}

// Plain HTTP on the LAN is the fastest path on a TV CPU (no TLS), so try that
// first, then the plex.direct HTTPS URLs, then remote, then relay.
export function candidateUris(resource) {
  const conns = resource.connections || [];
  const local = conns.filter(c => c.local && !c.relay);
  const remote = conns.filter(c => !c.local && !c.relay);
  const relay = conns.filter(c => c.relay);
  const tiers = [];
  if (resource.httpsRequired !== true) {
    tiers.push(local.map(c => 'http://' + c.address + ':' + c.port));
  }
  tiers.push(local.map(c => c.uri));
  tiers.push(remote.map(c => c.uri));
  tiers.push(relay.map(c => c.uri));
  return tiers.filter(t => t.length);
}

function firstSuccess(promises) {
  return new Promise((resolve, reject) => {
    let pending = promises.length;
    if (!pending) reject(new Error('no candidates'));
    promises.forEach(p => p.then(resolve, () => { if (--pending === 0) reject(new Error('all failed')); }));
  });
}

export async function connect(resource) {
  const token = resource.accessToken;
  for (const tier of candidateUris(resource)) {
    try {
      const hit = await firstSuccess(tier.map(uri => probe(uri, token, 4000)));
      log('connected to', resource.name, 'via', hit.uri, hit.ms + 'ms');
      return hit.uri;
    } catch (e) {
      warn('connection tier failed', tier.join(', '));
    }
  }
  throw new Error('Could not reach ' + resource.name);
}

// ---------- Plex Home: managed users ----------
// Listing and switching always use the account (admin) token.

function normUser(u) {
  const flag = v => v === true || v === 1 || v === '1' || v === 'true';
  return {
    id: u.id, uuid: u.uuid, title: u.title || u.username || u.name,
    thumb: u.thumb, protected: flag(u.protected), admin: flag(u.admin), restricted: flag(u.restricted),
  };
}

function parseXmlUsers(text) {
  const doc = new DOMParser().parseFromString(text, 'text/xml');
  return Array.prototype.map.call(doc.getElementsByTagName('User'), el => {
    const u = {};
    Array.prototype.forEach.call(el.attributes, a => { u[a.name] = a.value; });
    return u;
  });
}

function findToken(text) {
  if (!text) return null;
  if (text.charAt(0) === '{') {
    const o = JSON.parse(text);
    const u = o.user || o;
    return u.authToken || u.authenticationToken || null;
  }
  const m = text.match(/(?:authenticationToken|authToken)="([^"]+)"/);
  return m ? m[1] : null;
}

export async function getHomeUsers(token) {
  try {
    const r = await request(TV + '/home/users', { token });
    const list = Array.isArray(r) ? r : (r.users || []);
    if (list.length) return list.map(normUser);
  } catch (e) {
    if (e.status === 401) throw e;
    warn('v2 home/users failed, trying v1', e.message);
  }
  const res = await request('https://plex.tv/api/home/users', { token, raw: true });
  const text = await res.text();
  const list = text.charAt(0) === '{'
    ? ((JSON.parse(text).MediaContainer || {}).User || [])
    : parseXmlUsers(text);
  return list.map(normUser);
}

// Returns the auth token for `user`. A wrong PIN rejects with status 401/403/422.
export async function switchHomeUser(token, user, pin) {
  const params = pin ? { pin } : undefined;
  if (user.uuid) {
    try {
      const res = await request(TV + '/home/users/' + user.uuid + '/switch', { method: 'POST', token, params, raw: true });
      const t = findToken(await res.text());
      if (t) return t;
    } catch (e) {
      if (e.status === 401 || e.status === 403 || e.status === 422) throw e;
      warn('v2 switch failed, trying v1', e.message);
    }
  }
  const res = await request('https://plex.tv/api/home/users/' + user.id + '/switch', { method: 'POST', token, params, raw: true });
  const t = findToken(await res.text());
  if (!t) throw new Error('No token for ' + user.title);
  return t;
}

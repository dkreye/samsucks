// Plex Media Server API, scoped to the features this client uses.
import { request, withQuery, identity } from './client.js';

const SUPPORTED_HUB_TYPES = { movie: 1, show: 1, episode: 1, season: 1, mixed: 1, clip: 1 };

export const isSmartCollection = c => c.smart === true || c.smart === 1 || c.smart === '1';

export class Server {
  constructor({ uri, token, name, id }) {
    this.uri = uri;
    this.token = token;
    this.name = name;
    this.id = id;
    this.cache = new Map();
  }

  async get(path, params, { maxAge = 0 } = {}) {
    const key = withQuery(path, params);
    if (maxAge) {
      const hit = this.cache.get(key);
      if (hit && Date.now() - hit.t < maxAge) return hit.data;
    }
    const json = await request(this.uri + path, { token: this.token, params });
    const data = json.MediaContainer || json;
    if (maxAge) this.cache.set(key, { t: Date.now(), data });
    return data;
  }

  invalidate() {
    this.cache.clear();
  }

  // Posters/backdrops resized (and optionally blurred) by the server, so the TV
  // only ever downloads and decodes pixels it actually shows.
  image(path, width, height, { blur = 0, quality = 85, format = 'jpeg' } = {}) {
    if (!path) return '';
    return withQuery(this.uri + '/photo/:/transcode', {
      width, height, minSize: 1, upscale: 1, blur: blur || undefined,
      quality, format, url: path, 'X-Plex-Token': this.token,
    });
  }

  url(path, params) {
    return withQuery(this.uri + path, Object.assign({ 'X-Plex-Token': this.token }, params));
  }

  async sections() {
    const mc = await this.get('/library/sections', null, { maxAge: 300000 });
    return (mc.Directory || []).filter(d => d.type === 'movie' || d.type === 'show');
  }

  async hubs() {
    const mc = await this.get('/hubs', { count: 24, includeExternalMedia: 0 });
    return (mc.Hub || []).filter(h => h.size > 0 && SUPPORTED_HUB_TYPES[h.type] && h.Metadata);
  }

  async sectionHubs(sectionId) {
    const mc = await this.get('/hubs/sections/' + sectionId, { count: 24 });
    return (mc.Hub || []).filter(h => h.size > 0 && SUPPORTED_HUB_TYPES[h.type] && h.Metadata);
  }

  async items(sectionId, start, size, { sort = 'titleSort', type } = {}) {
    const mc = await this.get('/library/sections/' + sectionId + '/all', {
      sort, type,
      'X-Plex-Container-Start': start,
      'X-Plex-Container-Size': size,
      excludeFields: 'summary,tagline',
    });
    return { total: mc.totalSize != null ? mc.totalSize : mc.size, items: mc.Metadata || [] };
  }

  async metadata(ratingKey) {
    const mc = await this.get('/library/metadata/' + ratingKey, { includeOnDeck: 1, includeExtras: 0 });
    const item = (mc.Metadata || [])[0];
    if (item && mc.OnDeck && mc.OnDeck.Metadata) item.onDeck = mc.OnDeck.Metadata[0];
    return item;
  }

  // All editions of a movie: same guid in the same library.
  async editions(item) {
    if (item.type !== 'movie' || !item.guid || !item.librarySectionID) return [];
    const mc = await this.get('/library/sections/' + item.librarySectionID + '/all', {
      type: 1, title: item.title, excludeFields: 'summary,tagline',
    });
    return (mc.Metadata || []).filter(m => m.guid === item.guid);
  }

  // The item's manual (non-smart) collections, each followed by the manual
  // collections of the same name in the other libraries:
  // [[{ title, section, items }, …same name elsewhere], …]
  async collections(item) {
    const tags = (item.Collection || []).map(c => c.tag);
    if (!tags.length || !item.librarySectionID) return [];
    const own = String(item.librarySectionID);
    const smart = isSmartCollection;
    let secs = await this.sections();
    if (!secs.some(s => String(s.key) === own)) secs = [{ key: own, title: item.librarySectionTitle || '' }].concat(secs);
    const lists = await Promise.all(secs.map(s =>
      this.get('/library/sections/' + s.key + '/collections', null, { maxAge: 300000 })
        .then(mc => (mc.Metadata || []).filter(c => tags.indexOf(c.title) !== -1 && !smart(c)).map(c => ({ c, s })), () => [])));
    const all = [].concat.apply([], lists);
    const load = x => this.children(x.c.ratingKey).then(items => ({ title: x.c.title, section: x.s.title, items }));
    return Promise.all(all.filter(x => String(x.s.key) === own).map(main =>
      Promise.all([main].concat(all.filter(o => String(o.s.key) !== own && o.c.title === main.c.title)).map(load))));
  }

  // A library's collections (manual and smart), A–Z; and one collection's
  // items in its own order.
  async sectionCollections(sectionId) {
    const mc = await this.get('/library/sections/' + sectionId + '/collections', null, { maxAge: 300000 });
    return mc.Metadata || [];
  }

  async collectionItems(ratingKey) {
    const mc = await this.get('/library/collections/' + ratingKey + '/children', { excludeFields: 'summary,tagline' });
    return mc.Metadata || [];
  }

  // Video playlists, and the items of one in playlist order.
  // A person's titles in the movie and show libraries, via the libraries'
  // tag filters (fields: actor, director, writer, producer), newest first.
  // (/library/people/<id>/media answers empty on some servers.)
  async personMedia(id, fields) {
    const sections = await this.sections();
    const lists = await Promise.all([].concat.apply([], sections.map(s => fields.map(f =>
      this.get('/library/sections/' + s.key + '/all', { [f]: id }).then(mc => mc.Metadata || [], () => [])))));
    const seen = {};
    const out = [];
    lists.forEach(l => l.forEach(m => { if (!seen[m.ratingKey]) { seen[m.ratingKey] = true; out.push(m); } }));
    return out.map((m, i) => [m, i])
      .sort((a, b) => (b[0].year || 0) - (a[0].year || 0) || a[1] - b[1]).map(p => p[0]);
  }

  async playlists() {
    const mc = await this.get('/playlists', { playlistType: 'video' });
    return mc.Metadata || [];
  }

  async playlistItems(ratingKey) {
    const mc = await this.get('/playlists/' + ratingKey + '/items');
    return mc.Metadata || [];
  }

  async children(ratingKey) {
    const mc = await this.get('/library/metadata/' + ratingKey + '/children', { excludeAllLeaves: 1 });
    return mc.Metadata || [];
  }

  async search(q) {
    const mc = await this.get('/hubs/search', { query: q, limit: 30, includeCollections: 0 });
    return (mc.Hub || []).filter(h => h.size > 0 && SUPPORTED_HUB_TYPES[h.type] && h.Metadata);
  }

  timeline(params) {
    return request(this.uri + '/:/timeline', { token: this.token, params, timeout: 8000 }).catch(() => {});
  }

  scrobble(ratingKey) {
    return request(this.uri + '/:/scrobble', {
      token: this.token, params: { identifier: 'com.plexapp.plugins.library', key: ratingKey },
    });
  }

  unscrobble(ratingKey) {
    return request(this.uri + '/:/unscrobble', {
      token: this.token, params: { identifier: 'com.plexapp.plugins.library', key: ratingKey },
    });
  }

  // HLS URL for content the TV can't direct play. Video is passed through when
  // possible; only the audio (e.g. DTS) or container gets converted.
  transcodeUrl(item, { session, offsetMs = 0, mediaIndex = 0, maxBitrate = 40000, resolution = '3840x2160', audioStreamID, subtitleStreamID } = {}) {
    const extra = [
      'add-transcode-target(type=videoProfile&context=streaming&protocol=hls&container=mpegts&videoCodec=h264,hevc&audioCodec=aac,ac3,eac3)',
      'add-direct-play-profile(type=videoProfile&container=mp4,mkv&videoCodec=h264,hevc&audioCodec=aac,ac3,eac3)',
    ].join('+');
    return withQuery(this.uri + '/video/:/transcode/universal/start.m3u8', Object.assign({}, identity(), {
      path: '/library/metadata/' + item.ratingKey,
      mediaIndex, partIndex: 0,
      protocol: 'hls', fastSeek: 1,
      directPlay: 0, directStream: 1, directStreamAudio: 1,
      offset: Math.floor(offsetMs / 1000),
      videoQuality: 100, videoResolution: resolution, maxVideoBitrate: maxBitrate,
      subtitles: subtitleStreamID ? 'burn' : 'none', subtitleSize: 100,
      audioBoost: 100, location: 'lan', copyts: 1,
      session, 'X-Plex-Session-Identifier': session,
      'X-Plex-Client-Profile-Extra': extra,
      'X-Plex-Token': this.token,
    }));
  }

  // Selected audio/subtitle streams are stored per part on the server.
  selectStreams(partId, { audioStreamID, subtitleStreamID }) {
    return request(this.uri + '/library/parts/' + partId, {
      method: 'PUT', token: this.token,
      params: { audioStreamID, subtitleStreamID, allParts: 1 },
    }).catch(() => {});
  }

  stopTranscode(session) {
    return request(this.uri + '/video/:/transcode/universal/stop', {
      token: this.token, params: { session }, timeout: 5000,
    }).catch(() => {});
  }
}

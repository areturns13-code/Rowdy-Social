/* Rowdy Social backend API — zero-dependency Node.
   Real routes for posts/likes/comments/follow/stories/reels/messages with
   Kids Safe rules enforced on the server too. In-memory store for now:
   a public launch needs a real database, sign-in, age checks + moderation.
   Run: node backend/server.js   (PORT env, default 8796) */
'use strict';
const http = require('http');
const crypto = require('crypto');
const C = require('../shared/core.js');

const store = {
  posts: [], stories: [], reels: [], follows: {}, threads: [],
  parental: { approvedContacts: [], commentsOn: true },
  users: [], sessions: {}, oauthStates: {}
};

/* ---------- accounts: email (real, local to this backend) + Google/GitHub OAuth ----------
   Email passwords are scrypt-hashed with a random salt, never stored plain.
   Sessions are random bearer tokens. Google/GitHub are real OAuth 2.0 flows
   but need Ji's own OAuth app credentials in server env (never in chat/code):
   GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET, GITHUB_CLIENT_ID/GITHUB_CLIENT_SECRET.
   Until then /api/auth/google|github answer 501 setup-needed — no fake login.
   See docs/AUTH.md. Store is in-memory (dev): restart = accounts gone. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function envAny(...names) { for (const n of names) if (process.env[n]) return process.env[n]; return ''; }
function oauthConfig(provider) {
  if (provider === 'google') return {
    id: envAny('GOOGLE_CLIENT_ID', 'ROWDY_GOOGLE_CLIENT_ID'),
    secret: envAny('GOOGLE_CLIENT_SECRET', 'ROWDY_GOOGLE_CLIENT_SECRET'),
    redirectUri: envAny('GOOGLE_REDIRECT_URI', 'ROWDY_GOOGLE_REDIRECT_URI'),
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    userUrl: 'https://openidconnect.googleapis.com/v1/userinfo',
    scope: 'openid email profile' };
  return {
    id: envAny('GITHUB_CLIENT_ID', 'ROWDY_GITHUB_CLIENT_ID'),
    secret: envAny('GITHUB_CLIENT_SECRET', 'ROWDY_GITHUB_CLIENT_SECRET'),
    redirectUri: envAny('GITHUB_REDIRECT_URI', 'ROWDY_GITHUB_REDIRECT_URI'),
    authorize: 'https://github.com/login/oauth/authorize',
    tokenUrl: 'https://github.com/login/oauth/access_token',
    userUrl: 'https://api.github.com/user',
    emailsUrl: 'https://api.github.com/user/emails',
    scope: 'read:user user:email' };
}
function authProviders() {
  const out = { email: { enabled: true, kind: 'local accounts on this backend' } };
  for (const provider of ['google', 'github']) {
    const c = oauthConfig(provider);
    out[provider] = { configured: !!(c.id && c.secret), setupNeeded: !(c.id && c.secret),
      callbackPath: '/api/auth/' + provider + '/callback',
      env: provider === 'google' ? ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET']
                                 : ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'] };
  }
  return out;
}
function publicUser(u) {
  return { id: u.id, name: u.name, email: u.email, handle: u.handle,
    providers: u.providers.slice(), createdAt: u.createdAt,
    accountType: u.accountType || 'adult', kidName: u.kidName || '' };
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return 'scrypt$' + salt + '$' + hash;
}
function checkPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const hash = crypto.scryptSync(String(password), parts[1], 64);
  const want = Buffer.from(parts[2], 'hex');
  return hash.length === want.length && crypto.timingSafeEqual(hash, want);
}
function makeHandle(email, name) {
  let base = String(name || email.split('@')[0]).toLowerCase().replace(/[^a-z0-9_]+/g, '');
  if (!base) base = 'rowdy';
  let handle = '@' + base, n = 1;
  while (store.users.some((u) => u.handle === handle)) handle = '@' + base + (++n);
  return handle;
}
function createSession(user) {
  const token = crypto.randomBytes(32).toString('hex');
  store.sessions[token] = { userId: user.id, createdAt: Date.now() };
  return token;
}
function sessionUser(req) {
  const m = String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  const sess = store.sessions[m[1].trim()];
  if (!sess) return null;
  return store.users.find((u) => u.id === sess.userId) || null;
}
function upsertOAuthUser(provider, profile) {
  // profile: {providerId, email, name}; link by provider id, else by email.
  let user = store.users.find((u) => u.oauth && u.oauth[provider] === profile.providerId);
  if (!user && profile.email)
    user = store.users.find((u) => u.email === profile.email);
  if (!user) {
    user = { id: C.makeId('user'), name: profile.name || 'Rowdy User',
      email: profile.email || '', handle: '', passwordHash: null,
      providers: [], oauth: {}, createdAt: Date.now() };
    user.handle = makeHandle(user.email || user.name, user.name);
    store.users.push(user);
  }
  user.oauth = user.oauth || {};
  user.oauth[provider] = profile.providerId;
  if (!user.providers.includes(provider)) user.providers.push(provider);
  if (!user.email && profile.email) user.email = profile.email;
  return user;
}
async function fetchJson(url, options) {
  const res = await fetch(url, options || {});
  const text = await res.text();
  let json = {}; try { json = JSON.parse(text); } catch { /* non-JSON */ }
  if (!res.ok) throw new Error(url.split('/')[2] + ' answered ' + res.status);
  return json;
}

function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization' });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (ch) => { data += ch; if (data.length > 2e6) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); } });
  });
}
function ctx(mode) {
  return { mode, approvedContacts: store.parental.approvedContacts,
    commentsOn: store.parental.commentsOn };
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname;
  if (req.method === 'OPTIONS') return send(res, 204, {});
  if (path === '/health') return send(res, 200, { ok: true, app: 'rowdy-social',
    modes: C.MODES, posts: store.posts.length, storage: 'memory (dev)',
    realtime: { websocket: '/ws', clients: clients.size },
    search: { route: '/api/search', types: C.SEARCH_TYPES },
    auth: authProviders() });

  /* ----- accounts ----- */
  if (path === '/api/auth/providers' && req.method === 'GET')
    return send(res, 200, { providers: authProviders(),
      note: 'Email accounts work now. Google/GitHub need OAuth app credentials in server env (docs/AUTH.md).' });
  if (path === '/api/auth/register' && req.method === 'POST') {
    const b = await readBody(req);
    const name = C.cleanText(b.name, 40);
    const email = String(b.email || '').trim().toLowerCase();
    const password = String(b.password || '');
    if (!name) return send(res, 422, { error: 'Add your name.' });
    if (!EMAIL_RE.test(email)) return send(res, 422, { error: 'That email does not look right.' });
    if (password.length < 8) return send(res, 422, { error: 'Password needs 8+ characters.' });
    const accountType = b.accountType === 'kids' ? 'kids' : 'adult';
    const kidName = C.cleanText(b.kidName, 40);
    const parentPin = String(b.parentPin || '');
    if (accountType === 'kids' && !kidName)
      return send(res, 422, { error: 'Add the kid display name.' });
    if (accountType === 'kids' && !/^\d{4,8}$/.test(parentPin))
      return send(res, 422, { error: 'Parent PIN needs 4-8 digits.' });
    if (store.users.some((u) => u.email === email))
      return send(res, 409, { error: 'That email already has an account. Sign in instead.' });
    const user = { id: C.makeId('user'), name, email, handle: makeHandle(email, name),
      passwordHash: hashPassword(password), providers: ['email'], oauth: {},
      accountType, kidName: accountType === 'kids' ? kidName : '',
      parentPinHash: accountType === 'kids' ? hashPassword(parentPin) : null,
      createdAt: Date.now() };
    store.users.push(user);
    return send(res, 201, { user: publicUser(user), token: createSession(user) });
  }
  if (path === '/api/auth/login' && req.method === 'POST') {
    const b = await readBody(req);
    const ident = String(b.email || b.identifier || '').trim().toLowerCase();
    const user = store.users.find((u) => u.email === ident ||
      String(u.handle || '').toLowerCase() === ident ||
      String(u.handle || '').toLowerCase() === '@' + ident ||
      String(u.name || '').toLowerCase() === ident);
    if (!user || !user.passwordHash || !checkPassword(b.password || '', user.passwordHash))
      return send(res, 401, { error: 'Username/email or password is wrong.' });
    return send(res, 200, { user: publicUser(user), token: createSession(user) });
  }
  if (path === '/api/auth/me' && req.method === 'GET') {
    const user = sessionUser(req);
    if (!user) return send(res, 401, { error: 'Not signed in.' });
    return send(res, 200, { user: publicUser(user) });
  }
  if (path === '/api/auth/logout' && req.method === 'POST') {
    const m = String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i);
    if (m) delete store.sessions[m[1].trim()];
    return send(res, 200, { ok: true });
  }
  const oauthMatch = path.match(/^\/api\/auth\/(google|github)(\/callback)?$/);
  if (oauthMatch && req.method === 'GET') {
    const provider = oauthMatch[1], cfg = oauthConfig(provider);
    const label = provider === 'google' ? 'Google' : 'GitHub';
    if (!cfg.id || !cfg.secret)
      return send(res, 501, { error: label + ' sign-in is setup-needed: create a ' + label +
        ' OAuth app and set ' + authProviders()[provider].env.join(' + ') +
        ' in the backend env (never in chat). See docs/AUTH.md.',
        setupNeeded: true, provider, callbackPath: '/api/auth/' + provider + '/callback' });
    const redirectUri = cfg.redirectUri ||
      ('http://' + (req.headers.host || 'localhost') + '/api/auth/' + provider + '/callback');
    if (!oauthMatch[2]) {
      const state = crypto.randomBytes(16).toString('hex');
      store.oauthStates[state] = { provider, createdAt: Date.now() };
      const q = new URLSearchParams({ client_id: cfg.id, redirect_uri: redirectUri,
        response_type: 'code', scope: cfg.scope, state });
      res.writeHead(302, { Location: cfg.authorize + '?' + q.toString() });
      return res.end();
    }
    const code = url.searchParams.get('code'), state = url.searchParams.get('state');
    const saved = state && store.oauthStates[state];
    if (state) delete store.oauthStates[state];
    if (!code || !saved || saved.provider !== provider ||
        Date.now() - saved.createdAt > 10 * 60 * 1000)
      return send(res, 400, { error: label + ' sign-in expired or was tampered with. Try again.' });
    try {
      const tokenJson = await fetchJson(cfg.tokenUrl, { method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: new URLSearchParams({ client_id: cfg.id, client_secret: cfg.secret,
          code, redirect_uri: redirectUri, grant_type: 'authorization_code' }).toString() });
      const access = tokenJson.access_token;
      if (!access) throw new Error(label + ' did not return an access token');
      const headers = { Authorization: 'Bearer ' + access, Accept: 'application/json',
        'User-Agent': 'Rowdy-Social' };
      const profile = await fetchJson(cfg.userUrl, { headers });
      let email = String(profile.email || '').toLowerCase();
      if (!email && cfg.emailsUrl) {
        const emails = await fetchJson(cfg.emailsUrl, { headers });
        const primary = (emails || []).find((e) => e.primary && e.verified) || (emails || [])[0];
        if (primary) email = String(primary.email || '').toLowerCase();
      }
      const user = upsertOAuthUser(provider, {
        providerId: String(profile.sub || profile.id || ''),
        email, name: C.cleanText(profile.name || profile.login, 40) });
      const token = createSession(user);
      const back = envAny('ROWDY_AUTH_REDIRECT');
      if (back) {
        res.writeHead(302, { Location: back + '#rowdyToken=' + token });
        return res.end();
      }
      return send(res, 200, { user: publicUser(user), token,
        note: 'Set ROWDY_AUTH_REDIRECT to send people back to the website after ' + label + ' sign-in.' });
    } catch (e) {
      return send(res, 502, { error: label + ' sign-in failed: ' + e.message });
    }
  }

  if (path === '/api/search' && req.method === 'GET') {
    const mode = url.searchParams.get('mode') || 'adult';
    if (!C.isMode(mode)) return send(res, 400, { error: 'mode must be kids or adult' });
    const type = url.searchParams.get('type') || 'all';
    if (!C.SEARCH_TYPES.includes(type))
      return send(res, 400, { error: 'type must be all, posts, videos, reels, people or hashtags' });
    const sort = url.searchParams.get('sort') || 'top';
    if (!['top', 'recent', 'liked'].includes(sort))
      return send(res, 400, { error: 'sort must be top, recent or liked' });
    const limit = Math.max(1, Math.min(100, parseInt(url.searchParams.get('limit'), 10) || 50));
    // People on the backend = registered users (name/handle/bio only,
    // never email) + post/reel authors. Kids Safe only sees kids content.
    const people = mode === 'adult'
      ? store.users.map((u) => ({ name: u.name, handle: u.handle, bio: '', sample: false }))
      : [];
    return send(res, 200, C.searchAll(
      { mode, posts: store.posts, reels: store.reels, people },
      url.searchParams.get('q') || '', { type, sort, limit }));
  }
  if (path === '/api/feed' && req.method === 'GET') {
    const mode = url.searchParams.get('mode') || 'adult';
    if (!C.isMode(mode)) return send(res, 400, { error: 'mode must be kids or adult' });
    return send(res, 200, { mode, posts: C.feedForMode(store.posts, mode, url.searchParams.get('q') || '') });
  }
  if (path === '/api/posts' && req.method === 'POST') {
    const b = await readBody(req);
    if (!C.isMode(b.mode)) return send(res, 400, { error: 'mode must be kids or adult' });
    const r = C.newPost(b.mode, C.cleanText(b.author, 40) || 'Anonymous', b.text, b.photo || null);
    if (!r.ok) return send(res, 422, { error: r.reason });
    if (/^[\w-]{3,80}$/.test(b.id||'') && !store.posts.some((x)=>x.id===b.id)) r.post.id=b.id;
    store.posts.unshift(r.post); broadcast('post.created', r.post.mode, { post: r.post });
    return send(res, 201, { post: r.post });
  }
  const likeMatch = path.match(/^\/api\/posts\/([\w-]+)\/like$/);
  if (likeMatch && req.method === 'POST') {
    const b = await readBody(req);
    const post = store.posts.find((p) => p.id === likeMatch[1]);
    if (!post) return send(res, 404, { error: 'post not found' });
    const handle=C.cleanText(b.handle,40)||'@me'; const likes=C.toggleLike(post,handle);
    broadcast('post.like', post.mode, { postId: post.id, handle, liked: post.likes.includes(handle), likes });
    return send(res, 200, { likes });
  }
  const repostMatch = path.match(/^\/api\/posts\/([\w-]+)\/repost$/);
  if (repostMatch && req.method === 'POST') {
    const b = await readBody(req);
    const post = store.posts.find((p) => p.id === repostMatch[1]);
    if (!post) return send(res, 404, { error: 'post not found' });
    const handle=C.cleanText(b.handle,40)||'@me'; const reposts=C.toggleRepost(post,handle);
    broadcast('post.repost', post.mode, { postId: post.id, handle, reposted: (post.reposts||[]).includes(handle), reposts });
    return send(res, 200, { reposts });
  }
  const commentMatch = path.match(/^\/api\/posts\/([\w-]+)\/comments$/);
  if (commentMatch && req.method === 'POST') {
    const b = await readBody(req);
    const post = store.posts.find((p) => p.id === commentMatch[1]);
    if (!post) return send(res, 404, { error: 'post not found' });
    const gate = C.canComment(ctx(post.mode));
    if (!gate.ok) return send(res, 403, { error: gate.reason });
    const r = C.addComment(post, post.mode, C.cleanText(b.author, 40) || 'Anonymous', b.text);
    if (!r.ok) return send(res, 422, { error: r.reason });
    broadcast('post.comment', post.mode, { postId: post.id, comment: r.comment });
    return send(res, 201, { comment: r.comment });
  }
  if (path === '/api/follow' && req.method === 'POST') {
    const b = await readBody(req);
    if (!C.isMode(b.mode)) return send(res, 400, { error: 'mode must be kids or adult' });
    const gate = C.canFollow(ctx(b.mode), b.author);
    if (!gate.ok) return send(res, 403, { error: gate.reason });
    const who = C.cleanText(b.handle, 40) || '@me';
    store.follows[who] = store.follows[who] || [];
    if (!store.follows[who].includes(b.author)) store.follows[who].push(b.author);
    return send(res, 200, { following: store.follows[who] });
  }
  if (path === '/api/stories' && req.method === 'GET') {
    const mode = url.searchParams.get('mode') || 'adult';
    return send(res, 200, { stories: store.stories.filter((s) => s.mode === mode) });
  }
  if (path === '/api/stories' && req.method === 'POST') {
    const b = await readBody(req);
    if (!C.isMode(b.mode)) return send(res, 400, { error: 'mode must be kids or adult' });
    const text = C.cleanText(b.text, C.MAX_STORY_CHARS);
    if (!text) return send(res, 422, { error: 'Write story text first.' });
    if (b.mode === 'kids' && C.containsBlocked(text).length)
      return send(res, 422, { error: 'Kids Safe blocked some words.' });
    const story = { id: C.makeId('story'), mode: b.mode,
      author: C.cleanText(b.author, 40) || 'Anonymous', text, createdAt: Date.now() };
    if (/^[\w-]{3,80}$/.test(b.id||'') && !store.stories.some((x)=>x.id===b.id)) story.id=b.id;
    store.stories.unshift(story); broadcast('story.created', story.mode, { story });
    return send(res, 201, { story });
  }
  if (path === '/api/reels' && req.method === 'GET') {
    const mode = url.searchParams.get('mode') || 'adult';
    return send(res, 200, { reels: store.reels.filter((r) => r.mode === mode) });
  }
  if (path === '/api/reels' && req.method === 'POST') {
    const b = await readBody(req);
    if (!C.isMode(b.mode)) return send(res, 400, { error: 'mode must be kids or adult' });
    const caption = C.cleanText(b.caption, C.MAX_REEL_CAPTION);
    if (!caption && !b.videoUrl) return send(res, 422, { error: 'Add a caption or video URL.' });
    if (b.mode === 'kids' && C.containsBlocked(caption).length)
      return send(res, 422, { error: 'Kids Safe blocked some words.' });
    const reel = { id: C.makeId('reel'), mode: b.mode,
      author: C.cleanText(b.author, 40) || 'Anonymous', caption,
      videoUrl: b.videoUrl || null, likes: [], comments: [], createdAt: Date.now() };
    store.reels.unshift(reel); broadcast('reel.created', reel.mode, { reel });
    return send(res, 201, { reel });
  }
  if (path === '/api/messages' && req.method === 'POST') {
    const b = await readBody(req);
    if (!C.isMode(b.mode)) return send(res, 400, { error: 'mode must be kids or adult' });
    const gate = C.canDM(ctx(b.mode), b.to);
    if (!gate.ok) return send(res, 403, { error: gate.reason });
    const text = C.cleanText(b.text, 500);
    if (!text) return send(res, 422, { error: 'Write a message first.' });
    if (b.mode === 'kids' && C.containsBlocked(text).length)
      return send(res, 422, { error: 'Kids Safe blocked some words.' });
    const msg = { id: C.makeId('msg'), mode: b.mode, from: C.cleanText(b.from, 40) || '@me',
      to: C.cleanText(b.to, 40), text, createdAt: Date.now() };
    if (/^[\w-]{3,80}$/.test(b.id||'')) msg.id=b.id;
    store.threads.push(msg); broadcastMessage(msg);
    return send(res, 201, { message: msg });
  }
  if (path === '/api/parental' && req.method === 'POST') {
    const b = await readBody(req);
    if (Array.isArray(b.approvedContacts))
      store.parental.approvedContacts = b.approvedContacts.map((s) => C.cleanText(s, 40)).filter(Boolean);
    if (typeof b.commentsOn === 'boolean') store.parental.commentsOn = b.commentsOn;
    return send(res, 200, { parental: store.parental });
  }
  return send(res, 404, { error: 'not found', routes: [
    'GET /health', 'GET /api/feed?mode=kids|adult&q=',
    'GET /api/search?mode=kids|adult&q=&type=all|posts|videos|reels|people|hashtags&sort=top|recent|liked', 'POST /api/posts',
    'POST /api/posts/:id/like', 'POST /api/posts/:id/repost', 'POST /api/posts/:id/comments', 'POST /api/follow',
    'GET|POST /api/stories', 'GET|POST /api/reels', 'POST /api/messages', 'POST /api/parental', 'WS /ws?mode=kids|adult&handle=@you',
    'GET /api/auth/providers', 'POST /api/auth/register', 'POST /api/auth/login',
    'GET /api/auth/me', 'POST /api/auth/logout', 'GET /api/auth/google|github (+/callback)'] });
}

/* ---------- real-time WebSocket (RFC 6455, zero dependencies) ----------
   Connect: ws://host/ws?mode=adult&handle=@you  (kids mode is separate:
   kids clients only ever receive kids events, adult only adult).
   Server -> client: hello, presence, post.created, post.like,
   post.repost, post.comment, story.created, reel.created,
   message.created (sender + recipient only), typing, pong, error.
   Client -> server: {type:'typing',to,typing}, {type:'message.send',to,text},
   {type:'post.create',text}, {type:'post.like',postId},
   {type:'post.comment',postId,text}, {type:'story.create',text}, {type:'ping'} */
const clients = new Set();
function wsAccept(key) {
  return crypto.createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
}
function wsFrame(text) {
  const payload = Buffer.from(text);
  let header;
  if (payload.length < 126) { header = Buffer.from([0x81, payload.length]); }
  else if (payload.length < 65536) {
    header = Buffer.alloc(4); header[0] = 0x81; header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10); header[0] = 0x81; header[1] = 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  return Buffer.concat([header, payload]);
}
function wsSend(client, obj) {
  try { client.socket.write(wsFrame(JSON.stringify(obj))); } catch { /* gone */ }
}
function presenceList(mode) {
  const seen = new Map();
  for (const c of clients) if (c.mode === mode) seen.set(c.handle.toLowerCase(), c.handle);
  return [...seen.values()];
}
function broadcast(type, mode, data) {
  const msg = { type, mode, ...data, at: Date.now() };
  for (const c of clients) if (c.mode === mode) wsSend(c, msg);
}
function broadcastPresence(mode) {
  broadcast('presence', mode, { online: presenceList(mode) });
}
function broadcastMessage(msg) {
  const out = { type: 'message.created', mode: msg.mode, message: msg, at: Date.now() };
  for (const c of clients) {
    if (c.mode !== msg.mode) continue;
    const h = c.handle.toLowerCase();
    if (h === String(msg.to).toLowerCase() || h === String(msg.from).toLowerCase()) wsSend(c, out);
  }
}
function handleWsAction(client, m) {
  const mode = client.mode;
  if (m.type === 'ping') return wsSend(client, { type: 'pong', at: Date.now() });
  if (m.type === 'typing') {
    const to = C.cleanText(m.to, 40);
    const gate = C.canDM(ctx(mode), to);
    if (!gate.ok) return wsSend(client, { type: 'error', error: gate.reason });
    for (const c of clients)
      if (c.mode === mode && c.handle.toLowerCase() === to.toLowerCase())
        wsSend(c, { type: 'typing', mode, from: client.handle, to, typing: !!m.typing, at: Date.now() });
    return;
  }
  if (m.type === 'message.send') {
    const to = C.cleanText(m.to, 40);
    const gate = C.canDM(ctx(mode), to);
    if (!gate.ok) return wsSend(client, { type: 'error', error: gate.reason });
    const text = C.cleanText(m.text, 500);
    if (!text) return wsSend(client, { type: 'error', error: 'Write a message first.' });
    if (mode === 'kids' && C.containsBlocked(text).length)
      return wsSend(client, { type: 'error', error: 'Kids Safe blocked some words.' });
    const msg = { id: /^[\w-]{3,80}$/.test(m.id || '') ? m.id : C.makeId('msg'),
      mode, from: client.handle, to, text, createdAt: Date.now() };
    store.threads.push(msg); broadcastMessage(msg); return;
  }
  if (m.type === 'post.create') {
    const r = C.newPost(mode, C.cleanText(m.author, 40) || client.handle, m.text, m.photo || null);
    if (!r.ok) return wsSend(client, { type: 'error', error: r.reason });
    if (/^[\w-]{3,80}$/.test(m.id || '') && !store.posts.some((x) => x.id === m.id)) r.post.id = m.id;
    store.posts.unshift(r.post); broadcast('post.created', mode, { post: r.post }); return;
  }
  if (m.type === 'post.like' || m.type === 'post.repost') {
    const post = store.posts.find((x) => x.id === m.postId && x.mode === mode);
    if (!post) return wsSend(client, { type: 'error', error: 'post not found' });
    if (m.type === 'post.like') {
      const likes = C.toggleLike(post, client.handle);
      broadcast('post.like', mode, { postId: post.id, handle: client.handle,
        liked: post.likes.includes(client.handle), likes });
    } else {
      const reposts = C.toggleRepost(post, client.handle);
      broadcast('post.repost', mode, { postId: post.id, handle: client.handle,
        reposted: (post.reposts || []).includes(client.handle), reposts });
    }
    return;
  }
  if (m.type === 'post.comment') {
    const post = store.posts.find((x) => x.id === m.postId && x.mode === mode);
    if (!post) return wsSend(client, { type: 'error', error: 'post not found' });
    const gate = C.canComment(ctx(mode));
    if (!gate.ok) return wsSend(client, { type: 'error', error: gate.reason });
    const r = C.addComment(post, mode, C.cleanText(m.author, 40) || client.handle, m.text);
    if (!r.ok) return wsSend(client, { type: 'error', error: r.reason });
    broadcast('post.comment', mode, { postId: post.id, comment: r.comment }); return;
  }
  if (m.type === 'story.create') {
    const text = C.cleanText(m.text, C.MAX_STORY_CHARS);
    if (!text) return wsSend(client, { type: 'error', error: 'Write story text first.' });
    if (mode === 'kids' && C.containsBlocked(text).length)
      return wsSend(client, { type: 'error', error: 'Kids Safe blocked some words.' });
    const story = { id: /^[\w-]{3,80}$/.test(m.id || '') ? m.id : C.makeId('story'),
      mode, author: C.cleanText(m.author, 40) || client.handle, text, createdAt: Date.now() };
    store.stories.unshift(story); broadcast('story.created', mode, { story }); return;
  }
  wsSend(client, { type: 'error', error: 'unknown realtime action: ' + String(m.type || '') });
}
function attachRealtime(server) {
  server.on('upgrade', (req, socket) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/ws' || !req.headers['sec-websocket-key']) { socket.destroy(); return; }
    const mode = url.searchParams.get('mode') || 'adult';
    if (!C.isMode(mode)) { socket.destroy(); return; }
    const handle = C.cleanText(url.searchParams.get('handle'), 40) || '@me';
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n' +
      'Connection: Upgrade\r\nSec-WebSocket-Accept: ' + wsAccept(req.headers['sec-websocket-key']) + '\r\n\r\n');
    const client = { socket, mode, handle };
    clients.add(client);
    wsSend(client, { type: 'hello', mode, handle, online: presenceList(mode), at: Date.now() });
    broadcastPresence(mode);
    let buf = Buffer.alloc(0); let fragments = [];
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      for (;;) {
        if (buf.length < 2) return;
        const fin = (buf[0] & 0x80) !== 0, opcode = buf[0] & 0x0f;
        const masked = (buf[1] & 0x80) !== 0;
        let len = buf[1] & 0x7f, off = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
        else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
        if (len > 2e6) { socket.destroy(); return; }
        const maskOff = off; if (masked) off += 4;
        if (buf.length < off + len) return;
        let payload = buf.subarray(off, off + len);
        if (masked) {
          const mask = buf.subarray(maskOff, maskOff + 4);
          payload = Buffer.from(payload.map((b, i) => b ^ mask[i % 4]));
        }
        buf = buf.subarray(off + len);
        if (opcode === 8) { socket.end(); return; }
        if (opcode === 9) { try { socket.write(Buffer.from([0x8a, 0])); } catch {} continue; }
        if (opcode === 0 || opcode === 1) {
          fragments.push(payload);
          if (!fin) continue;
          const text = Buffer.concat(fragments).toString('utf8'); fragments = [];
          try { handleWsAction(client, JSON.parse(text)); }
          catch { wsSend(client, { type: 'error', error: 'bad realtime message' }); }
        }
      }
    });
    const drop = () => { if (clients.delete(client)) broadcastPresence(mode); };
    socket.on('close', drop); socket.on('error', drop);
  });
  return server;
}

if (require.main === module) {
  const port = process.env.PORT || 8796;
  attachRealtime(http.createServer((req, res) => handle(req, res).catch((e) => send(res, 500, { error: String(e) }))))
    .listen(port, () => console.log('Rowdy Social API on http://localhost:' + port));
}
module.exports = { handle, store, attachRealtime, clients };

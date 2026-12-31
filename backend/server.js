/* Rowdy Social backend API — zero-dependency Node.
   Real routes for posts/likes/comments/follow/stories/reels/messages with
   Kids Safe rules enforced on the server too. In-memory store for now:
   a public launch needs a real database, sign-in, age checks + moderation.
   Run: node backend/server.js   (PORT env, default 8796) */
'use strict';
const http = require('http');
const C = require('../shared/core.js');

const store = {
  posts: [], stories: [], reels: [], follows: {}, threads: [],
  parental: { approvedContacts: [], commentsOn: true }
};

function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type' });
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
    modes: C.MODES, posts: store.posts.length, storage: 'memory (dev)' });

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
    store.posts.unshift(r.post);
    return send(res, 201, { post: r.post });
  }
  const likeMatch = path.match(/^\/api\/posts\/([\w-]+)\/like$/);
  if (likeMatch && req.method === 'POST') {
    const b = await readBody(req);
    const post = store.posts.find((p) => p.id === likeMatch[1]);
    if (!post) return send(res, 404, { error: 'post not found' });
    return send(res, 200, { likes: C.toggleLike(post, C.cleanText(b.handle, 40) || '@me') });
  }
  const repostMatch = path.match(/^\/api\/posts\/([\w-]+)\/repost$/);
  if (repostMatch && req.method === 'POST') {
    const b = await readBody(req);
    const post = store.posts.find((p) => p.id === repostMatch[1]);
    if (!post) return send(res, 404, { error: 'post not found' });
    return send(res, 200, { reposts: C.toggleRepost(post, C.cleanText(b.handle, 40) || '@me') });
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
    store.stories.unshift(story);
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
    store.reels.unshift(reel);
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
    store.threads.push(msg);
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
    'GET /health', 'GET /api/feed?mode=kids|adult&q=', 'POST /api/posts',
    'POST /api/posts/:id/like', 'POST /api/posts/:id/repost', 'POST /api/posts/:id/comments', 'POST /api/follow',
    'GET|POST /api/stories', 'GET|POST /api/reels', 'POST /api/messages', 'POST /api/parental'] });
}

if (require.main === module) {
  const port = process.env.PORT || 8796;
  http.createServer((req, res) => handle(req, res).catch((e) => send(res, 500, { error: String(e) })))
    .listen(port, () => console.log('Rowdy Social API on http://localhost:' + port));
}
module.exports = { handle, store };

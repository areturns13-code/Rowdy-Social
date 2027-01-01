/* Rowdy Social tests: core rules + backend API + website/app files. */
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';

const require = createRequire(import.meta.url);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const C = require(path.join(root, 'shared/core.js'));
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('ok -', name); }
async function atest(name, fn) { await fn(); passed++; console.log('ok -', name); }

// --- X-style post system ---
test('text post with hashtags', () => {
  const r = C.newPost('adult', 'Ji', 'Hello Rowdy #Trucks #rowdy', null);
  assert.equal(r.ok, true);
  assert.deepEqual(r.post.tags, ['#trucks', '#rowdy']);
  assert.deepEqual(r.post.likes, []); assert.deepEqual(r.post.reposts, []);
});
test('empty post rejected, photo-only post ok', () => {
  assert.equal(C.newPost('adult', 'Ji', '  ', null).ok, false);
  assert.equal(C.newPost('adult', 'Ji', '', 'data:image/png;base64,x').ok, true);
});
test('post capped at 500 chars', () => {
  const r = C.newPost('adult', 'Ji', 'a'.repeat(900), null);
  assert.equal(r.post.text.length, 500);
});
test('like + repost toggle', () => {
  const p = C.newPost('adult', 'Ji', 'hi', null).post;
  assert.equal(C.toggleLike(p, '@me'), 1);
  assert.equal(C.toggleLike(p, '@me'), 0);
  assert.equal(C.toggleRepost(p, '@me'), 1);
  assert.equal(C.toggleRepost(p, '@me'), 0);
});
test('comment + reply counts', () => {
  const p = C.newPost('adult', 'Ji', 'hi', null).post;
  assert.equal(C.addComment(p, 'adult', 'Sam', 'Nice!').ok, true);
  assert.equal(p.comments.length, 1);
  assert.equal(C.addComment(p, 'adult', 'Sam', '').ok, false);
});
test('feed separates kids vs adult + search', () => {
  const posts = [C.newPost('kids', 'Kid', 'drawing #art', null).post,
    C.newPost('adult', 'Ji', 'truck #art', null).post];
  assert.equal(C.feedForMode(posts, 'kids', '').length, 1);
  assert.equal(C.feedForMode(posts, 'adult', '#art').length, 1);
  assert.equal(C.feedForMode(posts, 'adult', 'drawing').length, 0);
});

// --- Kids Safe rules ---
test('kids cannot DM strangers, approved contact ok', () => {
  const ctx = { mode: 'kids', approvedContacts: ['Mom'], commentsOn: true };
  assert.equal(C.canDM(ctx, 'Stranger').ok, false);
  assert.equal(C.canDM(ctx, 'mom').ok, true);
  assert.equal(C.canDM({ mode: 'adult', approvedContacts: [] }, 'Anyone').ok, true);
});
test('kids follow only parent-approved', () => {
  const ctx = { mode: 'kids', approvedContacts: ['Cousin Sam'] };
  assert.equal(C.canFollow(ctx, 'Rowdy Team (sample)').ok, false);
  assert.equal(C.canFollow(ctx, 'Cousin Sam').ok, true);
});
test('kids word + link filter on posts/comments', () => {
  assert.equal(C.validatePost('kids', 'you are stupid', false).ok, false);
  assert.equal(C.validatePost('kids', 'go to https://example.com', false).ok, false);
  assert.equal(C.validatePost('kids', 'I drew a truck', false).ok, true);
  assert.equal(C.validateComment('kids', 'meet me').ok, false);
  assert.equal(C.filterKidsText('that is stupid'), 'that is ***');
});
test('parent can turn kids comments off', () => {
  assert.equal(C.canComment({ mode: 'kids', commentsOn: false }).ok, false);
  assert.equal(C.canComment({ mode: 'kids', commentsOn: true }).ok, true);
  assert.equal(C.canComment({ mode: 'adult', commentsOn: false }).ok, true);
});
test('parent PIN hash + check', () => {
  const h = C.hashPin('1234');
  assert.notEqual(h, '1234');
  assert.equal(C.checkPin('1234', h), true);
  assert.equal(C.checkPin('9999', h), false);
});
test('screen time limit', () => {
  const start = 1_000_000;
  assert.equal(C.screenTimeLeft(start, 30, start + 10 * 60000).leftMinutes, 20);
  assert.equal(C.screenTimeLeft(start, 30, start + 31 * 60000).over, true);
  assert.equal(C.screenTimeLeft(start, 0, start).limited, false);
});

// --- files: website multi-page, app, no fake-user claims ---
test('website has 10 pages, instagram layout + stories + x posts in code', () => {
  const pages = ['index', 'explore', 'search', 'reels', 'create', 'profile', 'login', 'signup', 'messages', 'safety', 'about', 'contact', 'languages'];
  for (const p of pages) assert.ok(fs.existsSync(path.join(root, 'website', p + '.html')), p);
  const app = fs.readFileSync(path.join(root, 'website/js/app.js'), 'utf8');
  for (const needle of ['storiesRow', 'openStory', 'storysegments', 'repostbtn',
    'likebtn', 'commentform', 'followbtn', 'SAMPLE', 'canDM', 'parental'])
    assert.ok(app.includes(needle), needle);
  const css = fs.readFileSync(path.join(root, 'website/css/styles.css'), 'utf8');
  for (const needle of ['.stories', '.ring', '#bottomnav', '.reel', '.postphoto'])
    assert.ok(css.includes(needle), needle);
});
test('website core copy matches shared core', () => {
  assert.equal(fs.readFileSync(path.join(root, 'website/js/core.js'), 'utf8'),
    fs.readFileSync(path.join(root, 'shared/core.js'), 'utf8'));
});
test('expo app present with modes/feed/stories/reels/messages', () => {
  const app = fs.readFileSync(path.join(root, 'App.js'), 'utf8');
  for (const needle of ['Kids Safe', 'Adult', 'toggleRepost', 'canDM', 'AsyncStorage', 'SAMPLE'])
    assert.ok(app.includes(needle), needle);
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
  assert.equal(cfg.expo.name, 'Rowdy Social');
});
test('Rowdy Social logo is home, no duplicate Home nav word', () => {
  const web = fs.readFileSync(path.join(root, 'website/js/app.js'), 'utf8');
  // logo links home on every page (chrome), sidebar nav skips Home (PAGES.slice(1)),
  // mobile bottom bar keeps only the ⌂ icon via PAGES[0]
  assert.ok(web.includes('<a class="logo" href="index.html" aria-label="Rowdy Social — home"'));
  assert.ok(web.includes('PAGES.slice(1).map'));
  assert.ok(web.includes("[['index.html', 'Home', '⌂'], ['search.html', 'Search', '⌕']"));
  assert.ok(web.includes("['activity.html', 'Activity', '♡'], ['profile.html', 'Profile', '◉']]"));
  assert.ok(!web.includes('Home feed'));
  const app = fs.readFileSync(path.join(root, 'App.js'), 'utf8');
  assert.ok(app.includes("accessibilityLabel=\"Rowdy Social — home\" onPress={() => setTab('home')}"));
  assert.ok(app.includes("['home', '⌂', '']")); // bottom home icon kept, "Home" word removed
  assert.ok(!app.includes("['home', '⌂', 'Home']"));
});
test('no fake followers/users claims', () => {
  const all = ['website/js/app.js', 'App.js', 'website/about.html']
    .map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n').toLowerCase();
  assert.ok(all.includes('not real users'));
  assert.ok(!/1[,.]?000 followers|million users|verified celebrity/.test(all));
});

// --- backend API (real HTTP) ---
const { handle } = require(path.join(root, 'backend/server.js'));
const http = await import('node:http');
const server = http.createServer((req, res) => handle(req, res));
await new Promise((r) => server.listen(0, r));
const base = 'http://127.0.0.1:' + server.address().port;
async function call(method, p, body) {
  const res = await fetch(base + p, { method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
try {
  await atest('backend health', async () => {
    const r = await call('GET', '/health');
    assert.equal(r.status, 200); assert.equal(r.json.app, 'rowdy-social');
  });
  let postId;
  await atest('backend adult post + like + repost + comment', async () => {
    const r = await call('POST', '/api/posts', { mode: 'adult', author: 'Ji', text: 'First post #rowdy' });
    assert.equal(r.status, 201); postId = r.json.post.id;
    assert.equal((await call('POST', `/api/posts/${postId}/like`, { handle: '@me' })).json.likes, 1);
    assert.equal((await call('POST', `/api/posts/${postId}/repost`, { handle: '@me' })).json.reposts, 1);
    assert.equal((await call('POST', `/api/posts/${postId}/comments`, { author: 'Sam', text: 'Nice' })).status, 201);
  });
  await atest('backend kids feed separate + blocked words/links', async () => {
    assert.equal((await call('POST', '/api/posts', { mode: 'kids', author: 'Kid', text: 'my drawing' })).status, 201);
    assert.equal((await call('POST', '/api/posts', { mode: 'kids', author: 'Kid', text: 'stupid' })).status, 422);
    assert.equal((await call('POST', '/api/posts', { mode: 'kids', author: 'Kid', text: 'https://x.com' })).status, 422);
    const kids = await call('GET', '/api/feed?mode=kids');
    assert.ok(kids.json.posts.every((p) => p.mode === 'kids'));
    const adult = await call('GET', '/api/feed?mode=adult');
    assert.ok(adult.json.posts.every((p) => p.mode === 'adult'));
  });
  await atest('backend kids DM stranger blocked, approved ok', async () => {
    assert.equal((await call('POST', '/api/messages',
      { mode: 'kids', from: 'Kid', to: 'Stranger', text: 'hi' })).status, 403);
    await call('POST', '/api/parental', { approvedContacts: ['Mom'], commentsOn: true });
    assert.equal((await call('POST', '/api/messages',
      { mode: 'kids', from: 'Kid', to: 'Mom', text: 'hi mom' })).status, 201);
    assert.equal((await call('POST', '/api/follow',
      { mode: 'kids', handle: '@kid', author: 'Stranger' })).status, 403);
  });
  await atest('backend stories + reels per mode', async () => {
    assert.equal((await call('POST', '/api/stories', { mode: 'adult', author: 'Ji', text: 'story!' })).status, 201);
    assert.equal((await call('POST', '/api/reels', { mode: 'kids', author: 'Kid', caption: 'my reel' })).status, 201);
    assert.equal((await call('GET', '/api/stories?mode=kids')).json.stories.length, 0);
    assert.equal((await call('GET', '/api/reels?mode=kids')).json.reels.length, 1);
  });
} finally {
  server.close();
}


// --- languages: Instagram/X stack modules ---
test('language modules exist (Python/Django, Scala/Java, C++, PHP/Hack, Kotlin, Swift, TS/React, GraphQL)', () => {
  const langFiles = [
   'languages/python-django/rowdy_feed/logic.py','languages/python-django/rowdy_feed/models.py',
   'languages/python-django/rowdy_feed/views.py','languages/python-django/settings.py',
   'languages/scala-java/TimelineService.scala','languages/scala-java/FeedRanker.java',
   'languages/cpp/ranking.cpp','languages/php-hack/FeedService.php','languages/php-hack/feed.hack',
   'languages/kotlin/FeedViewModel.kt','languages/swift/FeedViewModel.swift',
   'languages/typescript-react/src/Feed.tsx','languages/typescript-react/src/api.ts',
   'languages/graphql/schema.graphql','languages/graphql/resolvers.ts','docs/LANGUAGES.md'];
  for (const f of langFiles) assert.ok(fs.existsSync(path.join(root,f)), 'missing '+f);
});
test('python-django logic runs', () => {
  execFileSync('python3',[path.join(root,'languages/python-django/test_logic.py')],{stdio:'pipe'});
});
test('cpp ranking compiles and runs', () => {
  execFileSync('g++',['-std=c++17',path.join(root,'languages/cpp/ranking.cpp'),'-o','/tmp/rowdy-ranking'],{stdio:'pipe'});
  assert.match(execFileSync('/tmp/rowdy-ranking',{encoding:'utf8'}),/cpp ranking OK/);
});
test('graphql schema has feed + kids-safe mutations', () => {
  const schema = fs.readFileSync(path.join(root,'languages/graphql/schema.graphql'),'utf8');
  assert.match(schema,/type Mutation/); assert.match(schema,/sendMessage/);
});
test('complex professional layout: rich sidebar, tabs, save, trending, grids, motion', () => {
  const web = fs.readFileSync(path.join(root, 'website/js/app.js'), 'utf8');
  for (const n of ['sideactions','notifPanel','createcta','feedtabs','data-feedtab','savebtn','photowrap','heartburst','trendrow','railstats','highlights','profiletabs','profilegrid','tileoverlay'])
    assert.ok(web.includes(n), n);
  const css = fs.readFileSync(path.join(root, 'website/css/styles.css'), 'utf8');
  for (const n of ['.sideicon','.navbadge','.feedtabs','.photowrap.burst','@keyframes burst','.exploregrid .tile.tall','.profilegrid','prefers-reduced-motion'])
    assert.ok(css.includes(n), n);
  const app = fs.readFileSync(path.join(root, 'App.js'), 'utf8');
  for (const n of ['feedTab','profileTab','gridTile','likeLine','saved'])
    assert.ok(app.includes(n), n);
});

// --- not just JS: TypeScript website, Python backend, Kotlin/Swift app parts ---
test('website is TypeScript source compiled to JS, languages page visible', () => {
  for (const f of ['website/ts/core.ts', 'website/ts/app.ts', 'website/tsconfig.json',
                   'website/languages.html'])
    assert.ok(fs.existsSync(path.join(root, f)), f);
  const ts = fs.readFileSync(path.join(root, 'website/ts/app.ts'), 'utf8');
  for (const n of ['renderLanguages', 'LANGUAGES', 'rowdyApiUrl', 'syncPostToBackend',
                   'interface AppPost', 'TypeScript', 'Kotlin', 'Swift', 'Python'])
    assert.ok(ts.includes(n), n);
  const coreTs = fs.readFileSync(path.join(root, 'website/ts/core.ts'), 'utf8');
  assert.ok(coreTs.includes('type Mode') && coreTs.includes('interface Post'));
  const js = fs.readFileSync(path.join(root, 'website/js/app.js'), 'utf8');
  assert.ok(js.includes('renderLanguages') && js.includes('langgrid'));
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(pkg.scripts['build:website'].includes('tsc'));
  assert.ok(pkg.scripts['backend:python'].includes('backend-python'));
  const app = fs.readFileSync(path.join(root, 'App.js'), 'utf8');
  assert.ok(app.includes('Languages — not just JavaScript'));
});
test('kotlin + swift app parts: feed, kids safety, api client', () => {
  for (const f of ['languages/kotlin/FeedViewModel.kt', 'languages/kotlin/KidsSafety.kt',
                   'languages/kotlin/RowdyApi.kt', 'languages/swift/FeedViewModel.swift',
                   'languages/swift/KidsSafety.swift', 'languages/swift/RowdyAPI.swift'])
    assert.ok(fs.existsSync(path.join(root, f)), f);
  const kt = fs.readFileSync(path.join(root, 'languages/kotlin/KidsSafety.kt'), 'utf8');
  assert.ok(kt.includes('canDm') && kt.includes('blockedWords'));
  const sw = fs.readFileSync(path.join(root, 'languages/swift/RowdyAPI.swift'), 'utf8');
  assert.ok(sw.includes('/api/posts') && sw.includes('URLSession'));
});
test('root index.html sends Pages visitors into the website, not README', () => {
  const rootIndex = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(rootIndex.includes('url=website/'));
  assert.ok(rootIndex.includes("location.replace('website/' + location.search + location.hash)"));
  assert.ok(rootIndex.includes('<a href="website/">'));
  assert.ok(fs.existsSync(path.join(root, '.nojekyll')));
  assert.ok(fs.existsSync(path.join(root, 'website/index.html')));
});
{
  const py = spawn('python3', [path.join(root, 'backend-python/server.py')],
    { env: { ...process.env, PORT: '18798' }, stdio: 'ignore' });
  const pyBase = 'http://127.0.0.1:18798';
  async function pycall(method, p, body) {
    const res = await fetch(pyBase + p, { method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, json: await res.json().catch(() => ({})) };
  }
  try {
    for (let i = 0; i < 50; i++) {
      try { if ((await fetch(pyBase + '/health')).ok) break; } catch { /* wait */ }
      await new Promise((r) => setTimeout(r, 100));
    }
    await atest('python backend health + post + like', async () => {
      const h = await pycall('GET', '/health');
      assert.equal(h.json.app, 'rowdy-social'); assert.equal(h.json.backend, 'python');
      const r = await pycall('POST', '/api/posts', { mode: 'adult', author: 'Ji', text: 'Python post #rowdy' });
      assert.equal(r.status, 201);
      assert.equal((await pycall('POST', `/api/posts/${r.json.post.id}/like`, { handle: '@me' })).json.likes, 1);
    });
    await atest('python backend kids rules: 422 post, 403 stranger DM', async () => {
      assert.equal((await pycall('POST', '/api/posts', { mode: 'kids', author: 'Kid', text: 'stupid' })).status, 422);
      assert.equal((await pycall('POST', '/api/messages', { mode: 'kids', from: 'Kid', to: 'Stranger', text: 'hi' })).status, 403);
      const feed = await pycall('GET', '/api/feed?mode=kids');
      assert.ok(feed.json.posts.every((p) => p.mode === 'kids'));
    });
  } finally { py.kill(); }
}

// --- real-time WebSocket (Node + Python): live posts/likes/comments/
//     stories/messages/typing/presence, kids/adult isolation ---
const net = await import('node:net');
const crypto = await import('node:crypto');
function wsClient(port, mode, handle) {
  return new Promise((resolve, reject) => {
    const key = crypto.randomBytes(16).toString('base64');
    const sock = net.connect(port, '127.0.0.1', () => {
      sock.write('GET /ws?mode=' + mode + '&handle=' + encodeURIComponent(handle) +
        ' HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
        'Sec-WebSocket-Key: ' + key + '\r\nSec-WebSocket-Version: 13\r\n\r\n');
    });
    const events = []; const waiters = [];
    let buf = Buffer.alloc(0); let upgraded = false;
    function deliver(ev) {
      events.push(ev);
      for (let i = waiters.length - 1; i >= 0; i--)
        if (waiters[i].pred(ev)) { waiters[i].resolve(ev); waiters.splice(i, 1); }
    }
    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (!upgraded) {
        const idx = buf.indexOf('\r\n\r\n');
        if (idx === -1) return;
        assert.match(buf.subarray(0, idx).toString(), /101/);
        buf = buf.subarray(idx + 4); upgraded = true;
        resolve(api);
      }
      for (;;) {
        if (buf.length < 2) return;
        let len = buf[1] & 0x7f, off = 2;
        if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
        else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
        if (buf.length < off + len) return;
        const payload = buf.subarray(off, off + len).toString();
        buf = buf.subarray(off + len);
        try { deliver(JSON.parse(payload)); } catch { /* ignore */ }
      }
    });
    sock.on('error', reject);
    const api = {
      events,
      send(obj) {
        const payload = Buffer.from(JSON.stringify(obj));
        const mask = crypto.randomBytes(4);
        let header;
        if (payload.length < 126) header = Buffer.from([0x81, 0x80 | payload.length]);
        else { header = Buffer.alloc(4); header[0] = 0x81; header[1] = 0x80 | 126;
          header.writeUInt16BE(payload.length, 2); }
        const masked = Buffer.from(payload.map((b, i) => b ^ mask[i % 4]));
        sock.write(Buffer.concat([header, mask, masked]));
      },
      waitFor(pred, ms = 3000) {
        const hit = events.find(pred);
        if (hit) return Promise.resolve(hit);
        return new Promise((res, rej) => {
          const w = { pred, resolve: res }; waiters.push(w);
          setTimeout(() => rej(new Error('ws waitFor timeout; got ' +
            events.map((e) => e.type).join(','))), ms);
        });
      },
      close() { sock.destroy(); },
    };
  });
}
{
  const { attachRealtime } = require(path.join(root, 'backend/server.js'));
  const rt = attachRealtime(http.createServer((req, res) => handle(req, res)));
  await new Promise((r) => rt.listen(0, r));
  const port = rt.address().port;
  const rtBase = 'http://127.0.0.1:' + port;
  const a = await wsClient(port, 'adult', '@alice');
  const b = await wsClient(port, 'adult', '@bob');
  const kid = await wsClient(port, 'kids', '@kid');
  try {
    await atest('realtime node: hello + presence', async () => {
      const hello = await a.waitFor((e) => e.type === 'hello');
      assert.equal(hello.handle, '@alice');
      const pres = await a.waitFor((e) => e.type === 'presence' && e.online.includes('@bob'));
      assert.ok(pres.online.includes('@alice'));
    });
    let livePostId;
    await atest('realtime node: REST post/like/comment/story broadcast live', async () => {
      const r = await fetch(rtBase + '/api/posts', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'adult', author: 'Alice', text: 'live post #rt' }) });
      livePostId = (await r.json()).post.id;
      const ev = await b.waitFor((e) => e.type === 'post.created' && e.post.id === livePostId);
      assert.equal(ev.post.text, 'live post #rt');
      await fetch(`${rtBase}/api/posts/${livePostId}/like`, { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ handle: '@bob' }) });
      assert.equal((await a.waitFor((e) => e.type === 'post.like' && e.postId === livePostId)).likes, 1);
      await fetch(`${rtBase}/api/posts/${livePostId}/comments`, { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ author: 'Bob', text: 'live comment' }) });
      assert.equal((await a.waitFor((e) => e.type === 'post.comment')).comment.text, 'live comment');
      await fetch(rtBase + '/api/stories', { method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'adult', author: 'Alice', text: 'live story' }) });
      assert.equal((await b.waitFor((e) => e.type === 'story.created')).story.text, 'live story');
    });
    await atest('realtime node: WS typing + message only to recipient', async () => {
      a.send({ type: 'typing', to: '@bob', typing: true });
      assert.equal((await b.waitFor((e) => e.type === 'typing')).from, '@alice');
      a.send({ type: 'message.send', to: '@bob', text: 'hi bob live' });
      assert.equal((await b.waitFor((e) => e.type === 'message.created')).message.text, 'hi bob live');
      assert.ok(!kid.events.some((e) => e.type === 'message.created'));
    });
    await atest('realtime node: kids isolation + stranger DM blocked', async () => {
      assert.ok(!kid.events.some((e) => e.mode === 'adult'));
      kid.send({ type: 'message.send', to: 'Stranger', text: 'hi' });
      assert.match((await kid.waitFor((e) => e.type === 'error')).error, /parent|stranger|approve/i);
      kid.send({ type: 'post.create', author: 'Kid', text: 'my live drawing' });
      assert.equal((await kid.waitFor((e) => e.type === 'post.created')).post.mode, 'kids');
      assert.ok(!a.events.some((e) => e.type === 'post.created' && e.post.mode === 'kids'));
    });
  } finally { a.close(); b.close(); kid.close(); rt.close(); }
}
{
  const py = spawn('python3', [path.join(root, 'backend-python/server.py')],
    { env: { ...process.env, PORT: '18991' }, stdio: 'ignore' });
  try {
    for (let i = 0; i < 50; i++) {
      try { if ((await fetch('http://127.0.0.1:18991/health')).ok) break; } catch { /* wait */ }
      await new Promise((r) => setTimeout(r, 100));
    }
    const a = await wsClient(18991, 'adult', '@alice');
    const b = await wsClient(18991, 'adult', '@bob');
    const kid = await wsClient(18991, 'kids', '@kid');
    try {
      await atest('realtime python: presence + live post/like/message/typing', async () => {
        await a.waitFor((e) => e.type === 'presence' && e.online.includes('@bob'));
        a.send({ type: 'post.create', author: 'Alice', text: 'python live #rt' });
        const ev = await b.waitFor((e) => e.type === 'post.created');
        assert.equal(ev.post.text, 'python live #rt');
        b.send({ type: 'post.like', postId: ev.post.id });
        assert.equal((await a.waitFor((e) => e.type === 'post.like')).likes, 1);
        a.send({ type: 'typing', to: '@bob', typing: true });
        assert.equal((await b.waitFor((e) => e.type === 'typing')).from, '@alice');
        a.send({ type: 'message.send', to: '@bob', text: 'python hi' });
        assert.equal((await b.waitFor((e) => e.type === 'message.created')).message.text, 'python hi');
        assert.ok(!kid.events.some((e) => e.mode === 'adult'));
        kid.send({ type: 'message.send', to: 'Stranger', text: 'hi' });
        assert.ok((await kid.waitFor((e) => e.type === 'error')).error.length > 0);
      });
    } finally { a.close(); b.close(); kid.close(); }
  } finally { py.kill(); }
}
test('website + app connect real-time (WebSocket, presence, typing)', () => {
  const web = fs.readFileSync(path.join(root, 'website/js/app.js'), 'utf8');
  for (const n of ['connectRealtime', 'applyRealtime', 'liveStatus', 'presenceLine',
                   'typingLine', 'message.send', 'post.created', 'syncFromBackend'])
    assert.ok(web.includes(n), n);
  const app = fs.readFileSync(path.join(root, 'App.js'), 'utf8');
  for (const n of ['new WebSocket', 'applyRealtime', 'connectBackend', 'typingFrom',
                   'Live real-time', 'message.send'])
    assert.ok(app.includes(n), n);
});



// --- accounts: email (real local) + Google/GitHub OAuth setup-needed ---
{
  const srv = http.createServer((req, res) => handle(req, res));
  await new Promise((r) => srv.listen(0, r));
  const abase = 'http://127.0.0.1:' + srv.address().port;
  async function acall(method, pth, body, token) {
    const res = await fetch(abase + pth, { method, redirect: 'manual',
      headers: { 'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, json: await res.json().catch(() => ({})) };
  }
  try {
    await atest('auth node: providers email ready, google/github setup-needed', async () => {
      const r = await acall('GET', '/api/auth/providers');
      assert.equal(r.json.providers.email.enabled, true);
      assert.equal(r.json.providers.google.setupNeeded, true);
      assert.equal(r.json.providers.github.setupNeeded, true);
      assert.deepEqual(r.json.providers.google.env, ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET']);
      assert.equal((await acall('GET', '/api/auth/google')).status, 501);
      const gh = await acall('GET', '/api/auth/github');
      assert.equal(gh.status, 501); assert.match(gh.json.error, /setup-needed/);
    });
    await atest('auth node: email register/login/me/logout, hashed password', async () => {
      const reg = await acall('POST', '/api/auth/register',
        { name: 'Ji Test', email: 'Ji@Example.com', password: 'password123' });
      assert.equal(reg.status, 201);
      assert.equal(reg.json.user.email, 'ji@example.com');
      assert.equal(reg.json.user.handle, '@jitest');
      assert.ok(reg.json.token.length >= 32);
      assert.equal((await acall('POST', '/api/auth/register',
        { name: 'Ji', email: 'ji@example.com', password: 'password123' })).status, 409);
      assert.equal((await acall('POST', '/api/auth/register',
        { name: 'Ji', email: 'bad', password: 'password123' })).status, 422);
      assert.equal((await acall('POST', '/api/auth/register',
        { name: 'Ji', email: 'a@b.co', password: 'short' })).status, 422);
      assert.equal((await acall('POST', '/api/auth/login',
        { email: 'ji@example.com', password: 'wrongwrong' })).status, 401);
      const login = await acall('POST', '/api/auth/login',
        { email: 'ji@example.com', password: 'password123' });
      assert.equal(login.status, 200);
      const me = await acall('GET', '/api/auth/me', null, login.json.token);
      assert.equal(me.json.user.name, 'Ji Test');
      assert.equal((await acall('GET', '/api/auth/me')).status, 401);
      await acall('POST', '/api/auth/logout', {}, login.json.token);
      assert.equal((await acall('GET', '/api/auth/me', null, login.json.token)).status, 401);
      const { store } = require(path.join(root, 'backend/server.js'));
      const stored = store.users.find((u) => u.email === 'ji@example.com');
      assert.match(stored.passwordHash, /^scrypt\$/);
      assert.ok(!stored.passwordHash.includes('password123'));
    });
  } finally { srv.close(); }
}
{
  const py = spawn('python3', [path.join(root, 'backend-python/server.py')],
    { env: { ...process.env, PORT: '18800' }, stdio: 'ignore' });
  const pbase = 'http://127.0.0.1:18800';
  async function pcall(method, pth, body, token) {
    const res = await fetch(pbase + pth, { method, redirect: 'manual',
      headers: { 'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, json: await res.json().catch(() => ({})) };
  }
  try {
    for (let i = 0; i < 50; i++) {
      try { if ((await fetch(pbase + '/health')).ok) break; } catch { /* wait */ }
      await new Promise((r) => setTimeout(r, 100));
    }
    await atest('auth python: email register/login/me + oauth setup-needed', async () => {
      const prov = await pcall('GET', '/api/auth/providers');
      assert.equal(prov.json.providers.email.enabled, true);
      assert.equal(prov.json.providers.google.setupNeeded, true);
      assert.equal((await pcall('GET', '/api/auth/github')).status, 501);
      const reg = await pcall('POST', '/api/auth/register',
        { name: 'Ji Test', email: 'ji@example.com', password: 'password123' });
      assert.equal(reg.status, 201); assert.equal(reg.json.user.handle, '@jitest');
      assert.equal((await pcall('POST', '/api/auth/register',
        { name: 'Ji', email: 'ji@example.com', password: 'password123' })).status, 409);
      assert.equal((await pcall('POST', '/api/auth/login',
        { email: 'ji@example.com', password: 'wrongwrong' })).status, 401);
      const login = await pcall('POST', '/api/auth/login',
        { email: 'ji@example.com', password: 'password123' });
      assert.equal(login.status, 200);
      assert.equal((await pcall('GET', '/api/auth/me', null, login.json.token)).json.user.email,
        'ji@example.com');
    });
  } finally { py.kill(); }
}
test('login UI website + app: email, Google, GitHub, setup-needed honest', () => {
  assert.ok(fs.existsSync(path.join(root, 'website/login.html')));
  assert.ok(fs.existsSync(path.join(root, 'docs/AUTH.md')));
  assert.ok(fs.existsSync(path.join(root, '.env.example')));
  const web = fs.readFileSync(path.join(root, 'website/js/app.js'), 'utf8');
  for (const n of ['renderLogin', 'Continue with Google', 'Continue with GitHub',
                   'Sign in with email', 'Create account', 'setup-needed',
                   'rowdyAccounts.v1', 'rowdySession.v1', 'rowdyToken',
                   '/api/auth/register', '/api/auth/providers', 'device-local'])
    assert.ok(web.includes(n), n);
  const app = fs.readFileSync(path.join(root, 'App.js'), 'utf8');
  for (const n of ['Continue with Google', 'Continue with GitHub', 'Sign in with email',
                   'emailAuth', 'oauth', 'rowdyAccounts.v1', 'rowdySession.v1',
                   'secureTextEntry', 'Setup-needed'])
    assert.ok(app.includes(n), n);
  const auth = fs.readFileSync(path.join(root, 'docs/AUTH.md'), 'utf8');
  for (const n of ['GOOGLE_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'ROWDY_AUTH_REDIRECT',
                   '/api/auth/google/callback', '/api/auth/github/callback', 'Kids Safe'])
    assert.ok(auth.includes(n), n);
});

test('explore tiles clickable open post, mobile grid no overflow', () => {
  const web = fs.readFileSync(path.join(root, 'website/js/app.js'), 'utf8');
  for (const n of ['data-open-post', 'postModal', 'postModalClose', 'openPostId'])
    assert.ok(web.includes(n), n);
  const css = fs.readFileSync(path.join(root, 'website/css/styles.css'), 'utf8');
  for (const n of ['repeat(3,minmax(0,1fr))', 'overflow-x:hidden', '.postmodal{', 'min-width:0'])
    assert.ok(css.includes(n), n);
  assert.ok(!web.includes('Trending hashtags and photo posts from this device'));
});

// --- search engine: posts, videos, reels, people, hashtags ---
test('search core: ranked across posts/videos/people/hashtags + filters', () => {
  const now = Date.now();
  const posts = [
    C.newPost('adult', 'Ji', 'Truck day with friends #trucks', null, now).post,
    C.newPost('adult', 'Sam', 'Cooking dinner tonight #food', null, now - 1000).post,
    C.newPost('kids', 'Kid', 'Truck drawing #trucks', null, now).post,
  ];
  posts[0].likes = ['@a', '@b'];
  const reels = [{ id: 'r1', mode: 'adult', author: 'Ji', caption: 'Truck video #trucks',
    likes: ['@a'], comments: [], createdAt: now, sample: false },
    { id: 'r2', mode: 'kids', author: 'Kid', caption: 'Truck song', likes: [],
      comments: [], createdAt: now, sample: false }];
  const data = { mode: 'adult', posts, reels,
    profile: { name: 'Ji', handle: '@ji', bio: 'trucks and code' }, following: [] };
  const all = C.searchAll(data, 'trucks');
  assert.equal(all.counts.posts, 1);
  assert.equal(all.counts.videos, 1);
  assert.equal(all.counts.reels, 1);
  assert.equal(all.hashtags[0].tag, '#trucks');
  assert.equal(all.hashtags[0].count, 2); // 1 post + 1 reel, kids excluded
  assert.ok(all.people.some((p) => p.name === 'Ji'));
  assert.equal(C.searchAll(data, 'trucks', { type: 'videos' }).posts.length, 0);
  assert.equal(C.searchAll(data, 'trucks', { type: 'videos' }).videos.length, 1);
  assert.equal(C.searchAll(data, 'sam', { type: 'people' }).people[0].name, 'Sam');
  assert.equal(C.searchAll(data, '#food', { type: 'hashtags' }).hashtags[0].tag, '#food');
  assert.equal(C.searchAll(data, 'zzzz').counts.all, 0);
  const trending = C.searchAll(data, '');
  assert.ok(trending.hashtags.length >= 2 && trending.posts.length === 2);
  const recent = C.searchAll(data, '', { sort: 'recent' });
  assert.equal(recent.posts[0].author, 'Ji');
  // Kids Safe search never sees Adult content or people.
  const kids = C.searchAll({ ...data, mode: 'kids' }, 'truck');
  assert.equal(kids.counts.posts, 1);
  assert.equal(kids.posts[0].author, 'Kid');
  assert.ok(!kids.people.some((p) => p.name === 'Sam'));
});
{
  const srv = http.createServer((req, res) => handle(req, res));
  await new Promise((r) => srv.listen(0, r));
  const sbase = 'http://127.0.0.1:' + srv.address().port;
  async function scall(method, pth, body) {
    const res = await fetch(sbase + pth, { method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, json: await res.json().catch(() => ({})) };
  }
  try {
    await atest('search node API: posts/videos/people/hashtags, kids isolated', async () => {
      await scall('POST', '/api/posts', { mode: 'adult', author: 'Ji Search',
        text: 'Searchable truck post #searchtest' });
      await scall('POST', '/api/reels', { mode: 'adult', author: 'Ji Search',
        caption: 'Searchable truck video #searchtest' });
      await scall('POST', '/api/posts', { mode: 'kids', author: 'Kid Search',
        text: 'Searchable truck drawing #searchtest' });
      const r = await scall('GET', '/api/search?mode=adult&q=searchtest');
      assert.equal(r.status, 200);
      assert.ok(r.json.counts.posts >= 1 && r.json.counts.videos >= 1);
      assert.ok(r.json.hashtags.some((t) => t.tag === '#searchtest'));
      assert.ok(r.json.people.some((p) => p.name === 'Ji Search'));
      assert.ok(!r.json.posts.some((p) => p.mode === 'kids'));
      const vids = await scall('GET', '/api/search?mode=adult&q=searchtest&type=videos');
      assert.equal(vids.json.posts.length, 0);
      assert.ok(vids.json.videos.length >= 1);
      const kids = await scall('GET', '/api/search?mode=kids&q=searchtest');
      assert.ok(kids.json.posts.every((p) => p.mode === 'kids'));
      assert.equal((await scall('GET', '/api/search?mode=adult&type=bogus')).status, 400);
      assert.equal((await scall('GET', '/api/search?mode=bogus')).status, 400);
    });
  } finally { srv.close(); }
}
{
  const py = spawn('python3', [path.join(root, 'backend-python/server.py')],
    { env: { ...process.env, PORT: '18801' }, stdio: 'ignore' });
  const pbase = 'http://127.0.0.1:18801';
  async function pcall(method, pth, body) {
    const res = await fetch(pbase + pth, { method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, json: await res.json().catch(() => ({})) };
  }
  try {
    for (let i = 0; i < 50; i++) {
      try { if ((await fetch(pbase + '/health')).ok) break; } catch { /* wait */ }
      await new Promise((r) => setTimeout(r, 100));
    }
    await atest('search python API: same routes + kids isolated', async () => {
      await pcall('POST', '/api/posts', { mode: 'adult', author: 'Ji Search',
        text: 'Python searchable post #pysearch' });
      await pcall('POST', '/api/reels', { mode: 'adult', author: 'Ji Search',
        caption: 'Python searchable video #pysearch' });
      await pcall('POST', '/api/posts', { mode: 'kids', author: 'Kid Search',
        text: 'Python searchable drawing #pysearch' });
      const r = await pcall('GET', '/api/search?mode=adult&q=pysearch');
      assert.equal(r.status, 200);
      assert.ok(r.json.counts.posts >= 1 && r.json.counts.videos >= 1);
      assert.ok(r.json.hashtags.some((t) => t.tag === '#pysearch'));
      assert.ok(r.json.people.some((p) => p.name === 'Ji Search'));
      assert.ok(!r.json.posts.some((p) => p.mode === 'kids'));
      const people = await pcall('GET', '/api/search?mode=adult&q=ji&type=people');
      assert.ok(people.json.people.length >= 1 && people.json.posts.length === 0);
      assert.equal((await pcall('GET', '/api/search?mode=adult&sort=bogus')).status, 400);
    });
  } finally { py.kill(); }
}
test('search UI website + app: page, filters, sort, backend merge', () => {
  assert.ok(fs.existsSync(path.join(root, 'website/search.html')));
  const web = fs.readFileSync(path.join(root, 'website/js/app.js'), 'utf8');
  for (const n of ['renderSearch', 'searchAll', 'data-searchtype', 'searchSort',
                   'rowdyRecentSearches', '/api/search', 'Trending hashtags',
                   'Videos &amp; Reels', 'search.html?q='])
    assert.ok(web.includes(n), n);
  const css = fs.readFileSync(path.join(root, 'website/css/styles.css'), 'utf8');
  for (const n of ['.searchbar{', '.searchreels{', '.personrow{', '.tag.on{'])
    assert.ok(css.includes(n), n);
  const app = fs.readFileSync(path.join(root, 'App.js'), 'utf8');
  for (const n of ["tab === 'search'", 'C.searchAll', 'searchType', 'searchSort',
                   '/api/search', "['search', '⌕', 'Search']", 'Trending hashtags'])
    assert.ok(app.includes(n), n);
});


test('signup screen: Adult | Kids Safe toggle website + app', () => {
  assert.ok(fs.existsSync(path.join(root, 'website/signup.html')));
  const web = fs.readFileSync(path.join(root, 'website/js/app.js'), 'utf8');
  for (const n of ['renderSignup', 'signuptoggle', 'signupAdult', 'signupKids',
                   'Create account', 'Parent PIN', 'Kid display name',
                   'I am 18 or older', 'parent or guardian', 'accountType'])
    assert.ok(web.includes(n), n);
  const css = fs.readFileSync(path.join(root, 'website/css/styles.css'), 'utf8');
  for (const n of ['.signuptoggle{', '.signuptogglebtn.on.kids{', '#14b8a6'])
    assert.ok(css.includes(n), n);
  const app = fs.readFileSync(path.join(root, 'App.js'), 'utf8');
  for (const n of ["tab === 'signup'", 'signupToggle', 'signupKidsOn',
                   'Kid display name', 'Parent PIN', 'accountType: signupType'])
    assert.ok(app.includes(n), n);
});
{
  const srv = spawn('node', [path.join(root, 'backend/server.js')],
    { env: { ...process.env, PORT: '18802' }, stdio: 'ignore' });
  const base = 'http://127.0.0.1:18802';
  async function call(body) {
    const res = await fetch(base + '/api/auth/register', { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, json: await res.json().catch(() => ({})) };
  }
  try {
    for (let i = 0; i < 50; i++) {
      try { if ((await fetch(base + '/health')).ok) break; } catch { /* wait */ }
      await new Promise((r) => setTimeout(r, 100));
    }
    await atest('signup backend: adult + kids parent account, PIN validated', async () => {
      const adult = await call({ name: 'Ji Adult', email: 'adult-signup@example.com',
        password: 'password123', accountType: 'adult' });
      assert.equal(adult.status, 201);
      assert.equal(adult.json.user.accountType, 'adult');
      const kids = await call({ name: 'Ji Parent', email: 'parent-signup@example.com',
        password: 'password123', accountType: 'kids', kidName: 'Little Ji', parentPin: '1234' });
      assert.equal(kids.status, 201);
      assert.equal(kids.json.user.accountType, 'kids');
      assert.equal(kids.json.user.kidName, 'Little Ji');
      assert.ok(!JSON.stringify(kids.json).includes('1234'), 'PIN never returned');
      assert.equal((await call({ name: 'P', email: 'nopin@example.com',
        password: 'password123', accountType: 'kids', kidName: 'K' })).status, 422);
      assert.equal((await call({ name: 'P', email: 'nokid@example.com',
        password: 'password123', accountType: 'kids', parentPin: '1234' })).status, 422);
    });
  } finally { srv.kill(); }
}

test('first post: cool gradient button, not a word link (website + app)', () => {
  const app = fs.readFileSync(path.join(root, 'website/js/app.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'website/css/styles.css'), 'utf8');
  const expo = fs.readFileSync(path.join(root, 'App.js'), 'utf8');
  assert.ok(app.includes('class="firstpostbtn" href="create.html"'));
  assert.ok(!app.includes('No posts yet. <a'), 'old word link gone');
  assert.ok(css.includes('.firstpostbtn{') && css.includes('linear-gradient(90deg,#f59e0b'));
  assert.ok(expo.includes('s.firstPostBtn') && expo.includes("setTab('create')"));
});

test('cool login screen: blue waves, toggle, Google/GitHub/email (website + app)', () => {
  const web = fs.readFileSync(path.join(root, 'website/js/app.js'), 'utf8');
  for (const n of ['loginwrap', 'authbgvideo', 'assets/login-bg.mp4', 'loginAdult', 'loginKids',
                   'Username or E-mail', 'Forgot password?', 'Continue with Google',
                   'Continue with GitHub', 'Not a member yet?', 'Register'])
    assert.ok(web.includes(n), n);
  const css = fs.readFileSync(path.join(root, 'website/css/styles.css'), 'utf8');
  for (const n of ['.loginwrap{', '.loginbtn{', '#22c55e', '.logingoogle{',
                   '.authbgvideo video{', 'object-fit:cover', '.authbgshade{',
                   'prefers-reduced-motion'])
    assert.ok(css.includes(n), n);
  const app = fs.readFileSync(path.join(root, 'App.js'), 'utf8');
  for (const n of ["tab === 'login'", 'loginType', 'ParkScene', 'parkFountain', 'Username or E-mail',
                   'Forgot password?', 'Continue with Google', 'Continue with GitHub',
                   'Not a member yet?'])
    assert.ok(app.includes(n), n);
});

test('Ji-supplied video background on login + signup (muted loop)', () => {
  const web = fs.readFileSync(path.join(root, 'website/js/app.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'website/css/styles.css'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'App.js'), 'utf8');
  assert.ok((web.match(/parkScene\(\)/g) || []).length >= 3, 'video bg on login + signup');
  for (const n of ['<video autoplay muted loop playsinline', 'assets/login-bg.mp4',
                   'poster="assets/login-bg-poster.jpg"', 'authbgvideo', 'authbgshade'])
    assert.ok(web.includes(n), n);
  for (const n of ['.authbgvideo{', '.authbgvideo video{', 'object-fit:cover'])
    assert.ok(css.includes(n), n);
  for (const f of ['website/assets/login-bg.mp4', 'assets/login-bg.mp4',
                   'website/assets/login-bg-poster.jpg', 'assets/login-bg-poster.jpg'])
    assert.ok(fs.statSync(path.join(root, f)).size > 50000, f);
  assert.ok(app.includes("require('./assets/login-bg.mp4')") && app.includes('expo-video')
    && app.includes('p.loop = true') && app.includes('p.muted = true'));
});

test('deploy.yml: GitHub Pages deploy workflow', () => {
  const yml = fs.readFileSync(path.join(root, '.github/workflows/deploy.yml'), 'utf8');
  for (const n of ['name: Deploy to GitHub Pages', 'branches: [main]', 'workflow_dispatch',
                   'pages: write', 'id-token: write', 'actions/checkout@v4',
                   'actions/configure-pages@v5', 'actions/upload-pages-artifact@v3',
                   'actions/deploy-pages@v4', 'path: .'])
    assert.ok(yml.includes(n), n);
});

test('Android APK + Mac app + alpha/beta/prerelease/release workflows', () => {
  const eas = JSON.parse(fs.readFileSync(path.join(root, 'eas.json'), 'utf8'));
  assert.equal(eas.build.preview.android.buildType, 'apk');
  assert.equal(eas.build.production.android.buildType, 'app-bundle');
  const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
  assert.equal(app.expo.android.package, 'com.palmyflask.rowdysocial');
  assert.ok(fs.statSync(path.join(root, 'assets/icon.png')).size > 1000);
  const desk = JSON.parse(fs.readFileSync(path.join(root, 'desktop/package.json'), 'utf8'));
  assert.equal(desk.build.mac.identity, null, 'Mac unsigned honest');
  assert.ok(JSON.stringify(desk.build.mac.target).includes('dmg'));
  assert.ok(fs.readFileSync(path.join(root, 'desktop/main.js'), 'utf8').includes('website'));
  const rel = fs.readFileSync(path.join(root, '.github/workflows/release.yml'), 'utf8');
  for (const n of ['assembleDebug', 'Rowdy-Social-android.apk', 'macos-latest',
                   'electron-builder --mac dmg zip', 'prerelease:', '-alpha', '-beta',
                   'softprops/action-gh-release@v2', 'workflow_call'])
    assert.ok(rel.includes(n), n);
  for (const ch of ['alpha', 'beta', 'prerelease']) {
    const y = fs.readFileSync(path.join(root, `.github/workflows/${ch}.yml`), 'utf8');
    assert.ok(y.includes('uses: ./.github/workflows/release.yml') && y.includes(`channel: ${ch}`), ch);
  }
  const doc = fs.readFileSync(path.join(root, 'docs/RELEASE.md'), 'utf8');
  for (const n of ['Android APK', 'Mac app', 'unsigned', 'right-click', 'Alpha', 'Beta', 'No iPhone'])
    assert.ok(doc.includes(n), n);
});

test('photo layout: white profile/feed/bottom bar website + app', () => {
  const web = fs.readFileSync(path.join(root, 'website/js/app.js'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'website/css/styles.css'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'App.js'), 'utf8');
  for (const n of ['feedtop','Camera — create post','aria-label="Messages"','profiletop','nickname',
                   'Edit Profile','Story Highlights','profilestats','gradienttile','renderActivity',
                   "'Tagged'"])
    assert.ok(web.includes(n), 'web ' + n);
  for (const n of ['body:not([data-page="login"])','--bg:#fff','.editprofilebtn','.profiletabs button',
                   '#bottomnav{background:#fff!important'])
    assert.ok(css.includes(n), 'css ' + n);
  assert.ok(fs.existsSync(path.join(root, 'website/activity.html')));
  for (const n of ["tab === 'activity'", 'Edit Profile', 'Story Highlights', 'profileStats',
                   "['activity', '♡', 'Activity']", "backgroundColor: '#ffffff'",
                   'Camera — create post', 'nickname'])
    assert.ok(app.includes(n), 'app ' + n);
  // login/signup keep the dark video card, not the white theme
  assert.ok(css.includes('.logincard,.signupwrap .authcard{background:rgba(7,13,28,.62)'));
});

test('logo: camera outline cowboy hat star, not just R (website + app + favicon)', () => {
  for (const f of ['assets/logo.svg','website/assets/logo.svg','website/favicon.svg']) {
    const svg = fs.readFileSync(path.join(root,f),'utf8');
    assert.ok(svg.includes('Rowdy Social logo'), f);
    // Ji 2026-12-31: logo colors red white blue black only
    for (const c of ['#dc2626','#ffffff','#2563eb','#000000'])
      assert.ok(svg.includes(c), f+' has '+c);
    assert.ok(!/#fbbf24|#f97316|#e11d48|#9333ea|#f59e0b/i.test(svg), f+' no old orange/purple');
    // Ji 2026-12-31: ultra realistic 3D glossy icon
    for (const m of ['Ultra realistic 3D glossy','lens','metalWhite','feGaussianBlur','feTurbulence'])
      assert.ok(svg.includes(m), f+' ultra '+m);
  }
  for (const f of ['assets/icon.png','assets/logo.png','desktop/icon.png',
                   'website/assets/logo.png','website/favicon.png','website/favicon.ico',
                   'website/apple-touch-icon.png'])
    assert.ok(fs.statSync(path.join(root,f)).size > 1000, f);
  const web = fs.readFileSync(path.join(root,'website/js/app.js'),'utf8');
  const ts = fs.readFileSync(path.join(root,'website/ts/app.ts'),'utf8');
  for (const src of [web,ts]) {
    // header/login logo = ultra logo.png, cache-busted so the old cached logo.svg never shows
    assert.ok(src.includes('logobadge"><img src="assets/logo.png?v=ultra-'), 'header ultra logo.png cache-bust');
    assert.ok(src.includes('loginlogo"><img src="assets/logo.png?v=ultra-'), 'login ultra logo.png cache-bust');
    assert.ok(!src.includes('assets/logo.svg'), 'no old inline logo.svg');
    assert.ok(!src.includes('logobadge">R') && !src.includes('loginlogo">R'), 'no plain R logo');
  }
  const rootHtml = fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert.ok(rootHtml.includes('website/assets/logo.png?v=ultra-') && !rootHtml.includes('logo.svg'), 'root ultra logo.png');
  for (const f of fs.readdirSync(path.join(root,'website')).filter(x=>x.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(root,'website',f),'utf8');
    assert.ok(html.includes('rel="icon" href="favicon.png?v=ultra-'), 'favicon cache-bust '+f);
  }
  const app = fs.readFileSync(path.join(root,'App.js'),'utf8');
  assert.ok(app.includes("require('./assets/logo.png')") && !app.includes('loginLogoText'), 'app logo img');
  const cfg = JSON.parse(fs.readFileSync(path.join(root,'app.json'),'utf8'));
  assert.equal(cfg.expo.icon, './assets/icon.png');
  assert.equal(cfg.expo.web.favicon, './assets/logo.png');
});

console.log(`\n${passed} tests passed`);

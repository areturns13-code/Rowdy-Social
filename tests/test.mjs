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
  const pages = ['index', 'explore', 'reels', 'create', 'profile', 'messages', 'safety', 'about', 'contact', 'languages'];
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
  assert.ok(web.includes('[PAGES[0], PAGES[1], PAGES[3], PAGES[2], PAGES[5]]'));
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

console.log(`\n${passed} tests passed`);

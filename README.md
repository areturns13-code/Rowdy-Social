# Rowdy Social

Original social app + website by Jayden Imel (Ji): **Instagram layout**
(photo feed, stories circles on top, bottom nav, explore grid, reels),
**X post system** (short text posts up to 500 chars, hashtags, like,
comment/reply, repost, follow, share), and **Instagram-style stories**
(rings, segmented viewer, tap next/previous).

Two separate modes:

- **Adult** — photo + text feed, stories, reels, explore, messages, profile.
- **Kids Safe** — separate feed/profile/data, private by default,
  **no messages with strangers** (parent-approved contacts only),
  follow only parent-approved people, no outside links, word filter,
  parent PIN to leave Kids Safe, comments on/off, screen-time limit.

Not affiliated with Instagram, Meta, or X. No copied branding or assets.

## Honest status

- Sample posts/stories/reels are labelled **SAMPLE**. They are not real
  users. There are no fake followers.
- Website + app save your posts/profile/messages **on the device**
  (localStorage / AsyncStorage) and sync live when a backend is connected.
- **Real-time:** both backends run a zero-dependency WebSocket server
  (`/ws?mode=adult|kids&handle=@you`). Connected website/app clients get
  live posts, likes, reposts, comments, stories, reels, messages,
  typing indicators and online presence — no refresh. Events are
  mode-scoped on the server: Kids Safe clients never receive Adult
  events, messages go only to sender + recipient, and Kids Safe DM /
  word rules are enforced on WebSocket actions too.
- Two real zero-dependency backends with the same routes + Kids Safe
  rules enforced server-side: Node `backend/server.js` and Python
  `backend-python/server.py`. Connect either on the website Languages
  page or in the app Profile. Both use an in-memory store for now, so
  real-time works between people connected to the same running backend;
  it is not a hosted public service yet.
- **Login: email, Google, GitHub** (website Login page + app Profile).
- **Create account signup screen** (website `signup.html` + app): big
  **Adult | Kids Safe** toggle. Adult = own account (18+). Kids Safe =
  parent/guardian creates it (parent email/password, kid display name,
  parent PIN); kids never create their own account.
  Email accounts work now — on the connected backend (scrypt-hashed
  passwords, session tokens) or device-local with no backend.
  Google/GitHub are real OAuth flows on the backend, **setup-needed**
  until Ji adds his OAuth app client ID/secret to the backend env.
  See `docs/AUTH.md`.
- A public launch still needs: a database (backend accounts are
  in-memory), hosted photo/video uploads, age checks, and human
  moderation.
  Do not launch Kids mode publicly without those. See `docs/SAFETY.md`.

- **Search engine** (website Search page + app Search tab): ranked
  search over posts, videos, reels, people and hashtags, with
  All/Posts/Videos/Reels/People/Hashtags filters and Top/Recent/
  Most-liked sort. Empty search shows trending hashtags. Backend:
  `GET /api/search?mode=kids|adult&q=&type=&sort=` on both the Node
  and Python backends; website/app merge backend results when
  connected. Kids Safe search only sees Kids Safe content.

## Run it

Website (13 pages: Home, Explore, Search, Reels, Create, Messages, Profile,
Login, Sign up, Kids + Parents, About, Contact, Languages) — written in **TypeScript**
(`website/ts/`), compiled to `website/js/`:

```bash
npm run build:website  # tsc: website/ts/*.ts -> website/js/*.js
npm run website        # http://localhost:8797
```

Backend API — Node or Python, same routes:

```bash
npm run backend         # Node   http://localhost:8796/health
npm run backend:python  # Python http://localhost:8798/health
```

Expo app (iPhone/Android):

```bash
npm install
npm start              # scan the QR code with Expo Go
```

Tests:

```bash
npm test               # core + backend HTTP + real-time WebSocket (Node + Python)
```

## Structure

```text
index.html           Root redirect into website/ (GitHub Pages opens the app, not this README)
App.js               Expo app (feed, search, stories, reels, create, messages, profile)
app.json, eas.json   Expo / EAS config
website/ts/          Website TypeScript source (core.ts rules + app.ts UI)
website/             Multi-page website (13 HTML pages, css/, js/ compiled)
shared/core.js       Compiled core rules, used by app + Node backend + tests
backend/server.js    Node API, Kids Safe rules enforced server-side
backend-python/      Python API, same routes + rules (connect on Languages page)
tests/test.mjs       Tests
docs/SAFETY.md       Kids safety + parental controls + launch requirements
docs/AUTH.md         Email + Google + GitHub login, OAuth setup steps
desktop/             Mac app (Electron wrapper around website/)
docs/RELEASE.md      Android APK + Mac app, alpha/beta/prerelease/release
.env.example         Backend env names for OAuth (no real secrets)
languages/           Instagram/X stack: Python/Django, Scala/Java, C++,
                     PHP/Hack, Kotlin, Swift, TypeScript/React, GraphQL
                     (see docs/LANGUAGES.md for what is live vs source)
```

Contact: palmyflask@outlook.com · WhatsApp +1 (341) 204-3164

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
  (localStorage / AsyncStorage). Messages are not sent to real people yet.
- Two real zero-dependency backends with the same routes + Kids Safe
  rules enforced server-side: Node `backend/server.js` and Python
  `backend-python/server.py`. Connect either on the website Languages
  page. Both use an in-memory store for now.
- A public launch still needs: real accounts/sign-in, a database, hosted
  photo/video uploads, age checks, parent accounts, and human moderation.
  Do not launch Kids mode publicly without those. See `docs/SAFETY.md`.

## Run it

Website (10 pages: Home, Explore, Reels, Create, Messages, Profile,
Kids + Parents, About, Contact, Languages) — written in **TypeScript**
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
npm test               # core rules + backend HTTP + file checks
```

## Structure

```text
index.html           Root redirect into website/ (GitHub Pages opens the app, not this README)
App.js               Expo app (feed, stories, reels, create, messages, profile)
app.json, eas.json   Expo / EAS config
website/ts/          Website TypeScript source (core.ts rules + app.ts UI)
website/             Multi-page website (10 HTML pages, css/, js/ compiled)
shared/core.js       Compiled core rules, used by app + Node backend + tests
backend/server.js    Node API, Kids Safe rules enforced server-side
backend-python/      Python API, same routes + rules (connect on Languages page)
tests/test.mjs       Tests
docs/SAFETY.md       Kids safety + parental controls + launch requirements
languages/           Instagram/X stack: Python/Django, Scala/Java, C++,
                     PHP/Hack, Kotlin, Swift, TypeScript/React, GraphQL
                     (see docs/LANGUAGES.md for what is live vs source)
```

Contact: palmyflask@outlook.com · WhatsApp +1 (341) 204-3164

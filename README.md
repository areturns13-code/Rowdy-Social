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
- `backend/server.js` is a real zero-dependency Node API (posts, likes,
  reposts, comments, follow, stories, reels, messages, parental) with
  Kids Safe rules enforced server-side. It uses an in-memory store.
- A public launch still needs: real accounts/sign-in, a database, hosted
  photo/video uploads, age checks, parent accounts, and human moderation.
  Do not launch Kids mode publicly without those. See `docs/SAFETY.md`.

## Run it

Website (9 pages: Home, Explore, Reels, Create, Messages, Profile,
Kids + Parents, About, Contact):

```bash
npm run website        # http://localhost:8797
```

Backend API:

```bash
npm run backend        # http://localhost:8796/health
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
App.js               Expo app (feed, stories, reels, create, messages, profile)
app.json, eas.json   Expo / EAS config
shared/core.js       Shared rules: posts, likes, reposts, kids safety, PIN
website/             Multi-page website (9 HTML pages, css/, js/)
backend/server.js    Node API, Kids Safe rules enforced server-side
tests/test.mjs       Tests
docs/SAFETY.md       Kids safety + parental controls + launch requirements
languages/           Instagram/X stack: Python/Django, Scala/Java, C++,
                     PHP/Hack, Kotlin, Swift, TypeScript/React, GraphQL
                     (see docs/LANGUAGES.md for what is live vs source)
```

Contact: palmyflask@outlook.com · WhatsApp +1 (341) 204-3164

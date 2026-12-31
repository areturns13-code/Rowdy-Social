# Rowdy Social backend API

Zero-dependency Node. Run: `node backend/server.js` (PORT, default 8796).

Routes: `GET /health`, `GET /api/feed?mode=kids|adult&q=`,
`POST /api/posts`, `POST /api/posts/:id/like`, `POST /api/posts/:id/repost`,
`POST /api/posts/:id/comments`, `POST /api/follow`, `GET|POST /api/stories`,
`GET|POST /api/reels`, `POST /api/messages`, `POST /api/parental`.

Kids Safe rules are enforced here too: stranger DMs and unapproved follows
return 403; blocked words/links in kids posts return 422. Storage is
in-memory for development — a public launch needs a database, sign-in,
age checks and moderation (see ../docs/SAFETY.md).

# Rowdy Social backend API — Python

Instagram's backend is Python, so Rowdy Social has a Python backend too.
Same routes and Kids Safe rules as `backend/server.js` (Node) — the
website/app can connect to either one from the **Languages** page.

Zero dependencies (Python 3 standard library). Run:

```bash
npm run backend:python        # or: python3 backend-python/server.py
# http://localhost:8798/health   (PORT env to change)
```

Routes: `GET /health`, `GET /api/feed?mode=kids|adult&q=`,
`POST /api/posts`, `POST /api/posts/:id/like`, `POST /api/posts/:id/repost`,
`POST /api/posts/:id/comments`, `POST /api/follow`, `GET|POST /api/stories`,
`GET|POST /api/reels`, `POST /api/messages`, `POST /api/parental`.

Kids Safe enforced server-side: stranger DMs and unapproved follows
return 403; blocked words/links in kids posts return 422. Post validation
reuses `languages/python-django/rowdy_feed/logic.py`. Storage is in-memory
for development — a public launch needs a database, sign-in, age checks
and moderation (see ../docs/SAFETY.md).

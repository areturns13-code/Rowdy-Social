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
`GET /api/search?mode=kids|adult&q=&type=all|posts|videos|reels|people|hashtags&sort=top|recent|liked`,
`POST /api/posts`, `POST /api/posts/:id/like`, `POST /api/posts/:id/repost`,
`POST /api/posts/:id/comments`, `POST /api/follow`, `GET|POST /api/stories`,
`GET|POST /api/reels`, `POST /api/messages`, `POST /api/parental`,
`GET /api/auth/providers`, `POST /api/auth/register|login|logout`,
`GET /api/auth/me`, `GET /api/auth/google|github` (+ `/callback`).

Kids Safe enforced server-side: stranger DMs and unapproved follows
return 403; blocked words/links in kids posts return 422. Post validation
reuses `languages/python-django/rowdy_feed/logic.py`. Storage is in-memory
for development — a public launch needs a database, age checks
and moderation (see ../docs/SAFETY.md). Email accounts work now
(scrypt-hashed); Google/GitHub OAuth is setup-needed until client
ID/secret env vars are set (see ../docs/AUTH.md).


## Real-time WebSocket

`ws://localhost:PORT/ws?mode=adult&handle=@you` (mode `kids` is fully
separate). Server events: `hello`, `presence`, `post.created`,
`post.like`, `post.repost`, `post.comment`, `story.created`,
`reel.created`, `message.created` (sender + recipient only), `typing`.
Client actions: `typing`, `message.send`, `post.create`, `post.like`,
`post.repost`, `post.comment`, `story.create`, `ping`. REST writes
broadcast to connected clients too. Kids Safe rules apply to both.
Run: `python3 backend-python/server.py`

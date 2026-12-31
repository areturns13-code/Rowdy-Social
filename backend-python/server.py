#!/usr/bin/env python3
"""Rowdy Social backend API in Python (Instagram's backend is Python).

Same routes and Kids Safe rules as backend/server.js (Node), so the
website/app can connect to either one — see the Languages page.
Zero dependencies (standard library only). In-memory store for
development: a public launch needs a database, sign-in, age checks
and moderation (see docs/SAFETY.md).

Run:  python3 backend-python/server.py     (PORT env, default 8798)
"""
import base64
import hashlib
import json
import struct
import threading
import secrets
import urllib.request
import urllib.parse
import os
import re
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..",
                                "languages", "python-django"))
from rowdy_feed.logic import validate_post, can_dm  # noqa: E402

MODES = ("kids", "adult")
KIDS_BLOCKED = ["damn", "hell", "stupid", "idiot", "hate you", "kill",
                "address", "phone number", "meet me", "secret chat", "send pic"]
store = {"posts": [], "stories": [], "reels": [], "threads": [],
         "parental": {"approvedContacts": [], "commentsOn": True},
         "users": [], "sessions": {}, "oauthStates": {}}

# ---------- accounts: email (real, local to this backend) + Google/GitHub OAuth ----------
# Email passwords are scrypt-hashed with a random salt, never stored plain.
# Google/GitHub are real OAuth 2.0 flows but need Ji's own OAuth app
# credentials in server env (never in chat/code): GOOGLE_CLIENT_ID/SECRET,
# GITHUB_CLIENT_ID/SECRET. Until then they answer 501 setup-needed.
# See docs/AUTH.md. In-memory store: restart = accounts gone.
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")


def env_any(*names):
    for n in names:
        if os.environ.get(n):
            return os.environ[n]
    return ""


def oauth_config(provider):
    if provider == "google":
        return {"id": env_any("GOOGLE_CLIENT_ID", "ROWDY_GOOGLE_CLIENT_ID"),
                "secret": env_any("GOOGLE_CLIENT_SECRET", "ROWDY_GOOGLE_CLIENT_SECRET"),
                "redirectUri": env_any("GOOGLE_REDIRECT_URI", "ROWDY_GOOGLE_REDIRECT_URI"),
                "authorize": "https://accounts.google.com/o/oauth2/v2/auth",
                "tokenUrl": "https://oauth2.googleapis.com/token",
                "userUrl": "https://openidconnect.googleapis.com/v1/userinfo",
                "scope": "openid email profile"}
    return {"id": env_any("GITHUB_CLIENT_ID", "ROWDY_GITHUB_CLIENT_ID"),
            "secret": env_any("GITHUB_CLIENT_SECRET", "ROWDY_GITHUB_CLIENT_SECRET"),
            "redirectUri": env_any("GITHUB_REDIRECT_URI", "ROWDY_GITHUB_REDIRECT_URI"),
            "authorize": "https://github.com/login/oauth/authorize",
            "tokenUrl": "https://github.com/login/oauth/access_token",
            "userUrl": "https://api.github.com/user",
            "emailsUrl": "https://api.github.com/user/emails",
            "scope": "read:user user:email"}


def auth_providers():
    out = {"email": {"enabled": True, "kind": "local accounts on this backend"}}
    for provider in ("google", "github"):
        c = oauth_config(provider)
        out[provider] = {"configured": bool(c["id"] and c["secret"]),
                         "setupNeeded": not (c["id"] and c["secret"]),
                         "callbackPath": f"/api/auth/{provider}/callback",
                         "env": (["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]
                                 if provider == "google" else
                                 ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"])}
    return out


def public_user(u):
    return {"id": u["id"], "name": u["name"], "email": u["email"],
            "handle": u["handle"], "providers": list(u["providers"]),
            "createdAt": u["createdAt"],
            "accountType": u.get("accountType", "adult"),
            "kidName": u.get("kidName", "")}


def hash_password(password):
    salt = secrets.token_hex(16)
    digest = hashlib.scrypt(str(password).encode(), salt=bytes.fromhex(salt),
                            n=16384, r=8, p=1, dklen=64).hex()
    return f"scrypt${salt}${digest}"


def check_password(password, stored):
    parts = str(stored or "").split("$")
    if len(parts) != 3 or parts[0] != "scrypt":
        return False
    digest = hashlib.scrypt(str(password).encode(),
                            salt=bytes.fromhex(parts[1]),
                            n=16384, r=8, p=1, dklen=64).hex()
    return secrets.compare_digest(digest, parts[2])


def make_handle(email, name):
    base = re.sub(r"[^a-z0-9_]+", "", str(name or email.split("@")[0]).lower()) or "rowdy"
    handle, n = "@" + base, 1
    while any(u["handle"] == handle for u in store["users"]):
        n += 1
        handle = f"@{base}{n}"
    return handle


def create_session(user):
    token = secrets.token_hex(32)
    store["sessions"][token] = {"userId": user["id"],
                                "createdAt": int(time.time() * 1000)}
    return token


def upsert_oauth_user(provider, provider_id, email, name):
    user = next((u for u in store["users"]
                 if u.get("oauth", {}).get(provider) == provider_id), None)
    if not user and email:
        user = next((u for u in store["users"] if u["email"] == email), None)
    if not user:
        user = {"id": make_id("user"), "name": name or "Rowdy User",
                "email": email or "", "handle": "", "passwordHash": None,
                "providers": [], "oauth": {},
                "createdAt": int(time.time() * 1000)}
        user["handle"] = make_handle(user["email"] or user["name"], user["name"])
        store["users"].append(user)
    user.setdefault("oauth", {})[provider] = provider_id
    if provider not in user["providers"]:
        user["providers"].append(provider)
    if not user["email"] and email:
        user["email"] = email
    return user


def fetch_json(url, data=None, headers=None):
    req = urllib.request.Request(url, data=data, headers=headers or {})
    with urllib.request.urlopen(req, timeout=15) as res:
        return json.loads(res.read() or b"{}")
_counter = [0]


def clean(s, max_len=500):
    return " ".join(str(s or "").split())[:max_len]


def make_id(prefix):
    _counter[0] += 1
    return f"{prefix}_{int(time.time()*1000):x}{_counter[0]:x}"


def blocked(text):
    low = " " + (text or "").lower() + " "
    return [w for w in KIDS_BLOCKED if w in low]


# ---------- real-time WebSocket (RFC 6455, standard library only) ----------
# Connect: ws://host/ws?mode=adult&handle=@you — kids clients only ever
# receive kids events, adult only adult. Events/actions match the Node
# backend: hello, presence, post.created/like/repost/comment,
# story.created, reel.created, message.created (sender+recipient only),
# typing; client sends typing, message.send, post.create, post.like,
# post.comment, story.create, ping.
_ws_clients = set()
_ws_meta = {}
clients_lock = threading.Lock()


def ws_frame(text):
    payload = text.encode()
    if len(payload) < 126:
        header = bytes([0x81, len(payload)])
    elif len(payload) < 65536:
        header = bytes([0x81, 126]) + struct.pack(">H", len(payload))
    else:
        header = bytes([0x81, 127]) + struct.pack(">Q", len(payload))
    return header + payload


def ws_send(client, obj):
    try:
        with client["lock"]:
            client["sock"].sendall(ws_frame(json.dumps(obj)))
    except Exception:
        pass


def presence_list(mode):
    seen = {}
    with clients_lock:
        for c in list(_ws_meta.values()):
            if c["mode"] == mode:
                seen[c["handle"].lower()] = c["handle"]
    return list(seen.values())


def broadcast(kind, mode, data):
    msg = {"type": kind, "mode": mode, "at": int(time.time() * 1000), **data}
    with clients_lock:
        targets = [c for c in _ws_meta.values() if c["mode"] == mode]
    for c in targets:
        ws_send(c, msg)


def broadcast_presence(mode):
    broadcast("presence", mode, {"online": presence_list(mode)})


def broadcast_message(msg):
    out = {"type": "message.created", "mode": msg["mode"], "message": msg,
           "at": int(time.time() * 1000)}
    with clients_lock:
        targets = [c for c in _ws_meta.values() if c["mode"] == msg["mode"] and
                   c["handle"].lower() in (str(msg["to"]).lower(),
                                           str(msg["from"]).lower())]
    for c in targets:
        ws_send(c, out)


def ws_action(client, m):
    mode, handle = client["mode"], client["handle"]
    kind = m.get("type")
    if kind == "ping":
        return ws_send(client, {"type": "pong", "at": int(time.time() * 1000)})
    if kind == "typing":
        to = clean(m.get("to"), 40)
        gate = can_dm(mode, to, store["parental"]["approvedContacts"])
        if not gate["ok"]:
            return ws_send(client, {"type": "error", "error": gate["reason"]})
        with clients_lock:
            targets = [c for c in _ws_meta.values() if c["mode"] == mode
                       and c["handle"].lower() == to.lower()]
        for c in targets:
            ws_send(c, {"type": "typing", "mode": mode, "from": handle,
                        "to": to, "typing": bool(m.get("typing")),
                        "at": int(time.time() * 1000)})
        return
    if kind == "message.send":
        to = clean(m.get("to"), 40)
        gate = can_dm(mode, to, store["parental"]["approvedContacts"])
        if not gate["ok"]:
            return ws_send(client, {"type": "error", "error": gate["reason"]})
        text = clean(m.get("text"))
        if not text:
            return ws_send(client, {"type": "error",
                                    "error": "Write a message first."})
        if mode == "kids" and blocked(text):
            return ws_send(client, {"type": "error",
                                    "error": "Kids Safe blocked some words."})
        msg = {"id": m["id"] if re.match(r"^[\w-]{3,80}$", str(m.get("id") or ""))
               else make_id("msg"), "mode": mode, "from": handle, "to": to,
               "text": text, "createdAt": int(time.time() * 1000)}
        store["threads"].append(msg)
        return broadcast_message(msg)
    if kind == "post.create":
        v = validate_post(mode, m.get("text"), bool(m.get("photo")))
        if not v["ok"]:
            return ws_send(client, {"type": "error", "error": v["reason"]})
        post = {"id": m["id"] if re.match(r"^[\w-]{3,80}$", str(m.get("id") or ""))
                else make_id("post"), "mode": mode,
                "author": clean(m.get("author"), 40) or handle,
                "text": v["body"], "photo": m.get("photo"), "tags": v["tags"],
                "likes": [], "reposts": [], "comments": [],
                "createdAt": int(time.time() * 1000), "sample": False}
        store["posts"].insert(0, post)
        return broadcast("post.created", mode, {"post": post})
    if kind in ("post.like", "post.repost", "post.comment"):
        post = next((x for x in store["posts"]
                     if x["id"] == m.get("postId") and x["mode"] == mode), None)
        if not post:
            return ws_send(client, {"type": "error", "error": "post not found"})
        if kind == "post.comment":
            text = clean(m.get("text"), 240)
            if mode == "kids" and not store["parental"]["commentsOn"]:
                return ws_send(client, {"type": "error", "error":
                                        "Comments are turned off by a parent."})
            if not text or (mode == "kids" and blocked(text)):
                return ws_send(client, {"type": "error", "error":
                                        "Kids Safe blocked some words." if text
                                        else "Write a comment first."})
            comment = {"id": make_id("c"),
                       "author": clean(m.get("author"), 40) or handle,
                       "text": text, "createdAt": int(time.time() * 1000)}
            post["comments"].append(comment)
            return broadcast("post.comment", mode,
                             {"postId": post["id"], "comment": comment})
        key = "likes" if kind == "post.like" else "reposts"
        if handle in post[key]:
            post[key].remove(handle)
        else:
            post[key].append(handle)
        return broadcast(kind, mode,
                         {"postId": post["id"], "handle": handle,
                          "liked" if kind == "post.like" else "reposted":
                          handle in post[key], key: len(post[key])})
    if kind == "story.create":
        text = clean(m.get("text"), 150)
        if not text:
            return ws_send(client, {"type": "error",
                                    "error": "Write story text first."})
        if mode == "kids" and blocked(text):
            return ws_send(client, {"type": "error",
                                    "error": "Kids Safe blocked some words."})
        story = {"id": m["id"] if re.match(r"^[\w-]{3,80}$", str(m.get("id") or ""))
                 else make_id("story"), "mode": mode,
                 "author": clean(m.get("author"), 40) or handle, "text": text,
                 "caption": text, "createdAt": int(time.time() * 1000),
                 "sample": False}
        store["stories"].insert(0, story)
        return broadcast("story.created", mode, {"story": story})
    ws_send(client, {"type": "error",
                     "error": "unknown realtime action: " + str(kind or "")})


def read_exact(sock, n):
    data = b""
    while len(data) < n:
        chunk = sock.recv(n - len(data))
        if not chunk:
            raise ConnectionError("closed")
        data += chunk
    return data


# ---------- search engine (same ranking rules as shared/core.js) ----------
SEARCH_TYPES = ("all", "posts", "videos", "reels", "people", "hashtags")


def _tokens(query):
    return [t.lstrip("@") for t in re.split(r"[^a-z0-9_#@]+", str(query or "").lower()) if t]


def _text_score(haystack, tokens, weight):
    h = " " + str(haystack).lower() + " "
    score = 0.0
    for t in tokens:
        bare = t.lstrip("#")
        if not bare:
            continue
        if f"#{bare} " in h:
            score += 40 * weight
        elif f" {bare} " in h:
            score += 25 * weight
        elif bare in h:
            score += 10 * weight
    return score


def _engagement(likes, comments, reposts, created_at):
    age_hours = max(0, (time.time() * 1000 - (created_at or 0)) / 3600000)
    return likes * 3 + comments * 2 + reposts * 2 + max(0, 12 - age_hours / 24)


def _hashtags(text):
    seen = []
    for h in re.findall(r"#[a-zA-Z0-9_]+", str(text or "")):
        h = h.lower()
        if h not in seen:
            seen.append(h)
    return seen


def search_all(mode, query, type_="all", sort="top", limit=50):
    """Ranked search over posts, videos/reels, people, hashtags.
    Mode-scoped: Kids Safe only ever sees Kids Safe content."""
    tokens = _tokens(query)
    posts = [p for p in store["posts"] if p["mode"] == mode]
    reels = [r for r in store["reels"] if r.get("mode") == mode]

    def scored(items, text_of, author_of, likes_of, comments_of, reposts_of):
        out = []
        for item in items:
            eng = _engagement(likes_of(item), comments_of(item),
                              reposts_of(item), item.get("createdAt") or 0)
            score = (_text_score(text_of(item), tokens, 1)
                     + _text_score(author_of(item), tokens, 1.5) + eng)
            if not tokens or score > eng:
                out.append((score, item))
        if sort == "recent":
            out.sort(key=lambda x: -(x[1].get("createdAt") or 0))
        elif sort == "liked":
            out.sort(key=lambda x: (-len(x[1].get("likes") or []), -x[0]))
        else:
            out.sort(key=lambda x: (-x[0], -(x[1].get("createdAt") or 0)))
        return [item for _, item in out]

    found_posts = scored(
        posts, lambda p: p["text"] + " " + " ".join(p.get("tags") or []),
        lambda p: p["author"], lambda p: len(p.get("likes") or []),
        lambda p: len(p.get("comments") or []),
        lambda p: len(p.get("reposts") or []))
    found_reels = scored(
        reels, lambda r: r["caption"] + " " + " ".join(_hashtags(r["caption"])),
        lambda r: r["author"], lambda r: len(r.get("likes") or []),
        lambda r: len(r.get("comments") or []), lambda r: 0)

    people_map = {}

    def add_person(name, handle="", bio="", sample=False):
        key = name.lower()
        if key not in people_map:
            people_map[key] = {
                "name": name,
                "handle": handle or "@" + re.sub(r"[^a-z0-9_]+", "", name.lower()),
                "bio": bio, "sample": bool(sample), "posts": 0, "reels": 0,
                "following": False, "score": 0}
        return people_map[key]

    if mode == "adult":  # registered users: name/handle only, never email
        for u in store["users"]:
            add_person(u["name"], u["handle"])
    for p in posts:
        add_person(p["author"], sample=p.get("sample", False))["posts"] += 1
    for r in reels:
        add_person(r["author"], sample=r.get("sample", False))["reels"] += 1
    matched_authors = set()
    if tokens:  # authors of matching content are people results too
        matched_authors = {x["author"].lower()
                           for x in found_posts + found_reels}
    people = []
    for person in people_map.values():
        match = _text_score(person["name"] + " " + person["handle"] + " "
                            + person["bio"], tokens, 1)
        authored = person["name"].lower() in matched_authors
        if tokens and not match and not authored:
            continue
        person["score"] = (match * 2 + (15 if authored else 0)
                           + person["posts"] * 2 + person["reels"] * 2)
        people.append(person)
    people.sort(key=lambda p: -p["score"])

    tag_map = {}
    for p in posts:
        for t in (p.get("tags") or _hashtags(p["text"])):
            e = tag_map.setdefault(t.lower(), {"tag": t.lower(), "posts": 0,
                                               "reels": 0, "count": 0, "score": 0})
            e["posts"] += 1
            e["count"] += 1
    for r in reels:
        for t in _hashtags(r["caption"]):
            e = tag_map.setdefault(t, {"tag": t, "posts": 0, "reels": 0,
                                       "count": 0, "score": 0})
            e["reels"] += 1
            e["count"] += 1
    hashtags = []
    for entry in tag_map.values():
        match = _text_score(entry["tag"], tokens, 1)
        if tokens and not match:
            continue
        entry["score"] = match * 2 + entry["count"] * 5
        hashtags.append(entry)
    hashtags.sort(key=lambda t: -t["score"])

    counts = {"posts": len(found_posts), "videos": len(found_reels),
              "reels": len(found_reels), "people": len(people),
              "hashtags": len(hashtags)}
    counts["all"] = (counts["posts"] + counts["reels"] + counts["people"]
                     + counts["hashtags"])
    show_posts = type_ in ("all", "posts")
    show_reels = type_ in ("all", "videos", "reels")
    return {"query": str(query or "").strip()[:120], "mode": mode,
            "type": type_, "sort": sort, "counts": counts,
            "posts": found_posts[:limit] if show_posts else [],
            "videos": found_reels[:limit] if show_reels else [],
            "reels": found_reels[:limit] if show_reels else [],
            "people": people[:limit] if type_ in ("all", "people") else [],
            "hashtags": hashtags[:limit] if type_ in ("all", "hashtags") else []}

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):  # quiet
        pass

    def send_json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def body(self):
        try:
            n = int(self.headers.get("Content-Length") or 0)
            return json.loads(self.rfile.read(n) or b"{}")
        except Exception:
            return {}

    def do_OPTIONS(self):
        self.send_json(204, {})

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/ws":
            return self.handle_ws(url)
        q = parse_qs(url.query)
        mode = (q.get("mode") or ["adult"])[0]
        if url.path == "/health":
            return self.send_json(200, {"ok": True, "app": "rowdy-social",
                                        "backend": "python", "modes": list(MODES),
                                        "posts": len(store["posts"]),
                                        "storage": "memory (dev)",
                                        "search": {"route": "/api/search", "types": list(SEARCH_TYPES)},
                                        "realtime": {"websocket": "/ws",
                                                     "clients": len(_ws_meta)},
                                        "auth": auth_providers()})

        if url.path == "/api/auth/providers":
            return self.send_json(200, {"providers": auth_providers(),
                "note": "Email accounts work now. Google/GitHub need OAuth app credentials in server env (docs/AUTH.md)."})
        if url.path == "/api/auth/me":
            user = self.session_user()
            if not user:
                return self.send_json(401, {"error": "Not signed in."})
            return self.send_json(200, {"user": public_user(user)})
        m = re.match(r"^/api/auth/(google|github)(/callback)?$", url.path)
        if m:
            return self.handle_oauth(m.group(1), bool(m.group(2)), q)
        if url.path == "/api/search":
            if mode not in MODES:
                return self.send_json(400, {"error": "mode must be kids or adult"})
            type_ = (q.get("type") or ["all"])[0]
            if type_ not in SEARCH_TYPES:
                return self.send_json(400, {"error": "type must be all, posts, videos, reels, people or hashtags"})
            sort = (q.get("sort") or ["top"])[0]
            if sort not in ("top", "recent", "liked"):
                return self.send_json(400, {"error": "sort must be top, recent or liked"})
            try:
                limit = max(1, min(100, int((q.get("limit") or ["50"])[0])))
            except ValueError:
                limit = 50
            return self.send_json(200, search_all(
                mode, (q.get("q") or [""])[0], type_, sort, limit))
        if url.path == "/api/feed":
            if mode not in MODES:
                return self.send_json(400, {"error": "mode must be kids or adult"})
            query = (q.get("q") or [""])[0].lower()
            posts = [p for p in store["posts"] if p["mode"] == mode
                     and (not query or query in
                          (p["text"] + " " + p["author"] + " " +
                           " ".join(p["tags"])).lower())]
            posts.sort(key=lambda p: -p["createdAt"])
            return self.send_json(200, {"mode": mode, "posts": posts})
        if url.path in ("/api/stories", "/api/reels"):
            key = url.path.split("/")[-1]
            return self.send_json(200, {key: [x for x in store[key]
                                              if x["mode"] == mode]})
        return self.send_json(404, {"error": "not found"})


    def session_user(self):
        m = re.match(r"^Bearer\s+(.+)$", self.headers.get("Authorization") or "", re.I)
        if not m:
            return None
        sess = store["sessions"].get(m.group(1).strip())
        if not sess:
            return None
        return next((u for u in store["users"] if u["id"] == sess["userId"]), None)

    def redirect(self, location):
        self.send_response(302)
        self.send_header("Location", location)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def handle_oauth(self, provider, is_callback, q):
        cfg = oauth_config(provider)
        label = "Google" if provider == "google" else "GitHub"
        if not cfg["id"] or not cfg["secret"]:
            return self.send_json(501, {
                "error": f"{label} sign-in is setup-needed: create a {label} OAuth app "
                         f"and set {' + '.join(auth_providers()[provider]['env'])} "
                         "in the backend env (never in chat). See docs/AUTH.md.",
                "setupNeeded": True, "provider": provider,
                "callbackPath": f"/api/auth/{provider}/callback"})
        redirect_uri = cfg["redirectUri"] or (
            "http://" + (self.headers.get("Host") or "localhost") +
            f"/api/auth/{provider}/callback")
        if not is_callback:
            state = secrets.token_hex(16)
            store["oauthStates"][state] = {"provider": provider,
                                           "createdAt": int(time.time() * 1000)}
            params = urllib.parse.urlencode({
                "client_id": cfg["id"], "redirect_uri": redirect_uri,
                "response_type": "code", "scope": cfg["scope"], "state": state})
            return self.redirect(cfg["authorize"] + "?" + params)
        code = (q.get("code") or [""])[0]
        state = (q.get("state") or [""])[0]
        saved = store["oauthStates"].pop(state, None)
        if (not code or not saved or saved["provider"] != provider or
                int(time.time() * 1000) - saved["createdAt"] > 10 * 60 * 1000):
            return self.send_json(400, {"error": f"{label} sign-in expired or was tampered with. Try again."})
        try:
            token_json = fetch_json(cfg["tokenUrl"], data=urllib.parse.urlencode({
                "client_id": cfg["id"], "client_secret": cfg["secret"],
                "code": code, "redirect_uri": redirect_uri,
                "grant_type": "authorization_code"}).encode(),
                headers={"Content-Type": "application/x-www-form-urlencoded",
                         "Accept": "application/json"})
            access = token_json.get("access_token")
            if not access:
                raise RuntimeError(f"{label} did not return an access token")
            headers = {"Authorization": "Bearer " + access,
                       "Accept": "application/json", "User-Agent": "Rowdy-Social"}
            profile = fetch_json(cfg["userUrl"], headers=headers)
            email = str(profile.get("email") or "").lower()
            if not email and cfg.get("emailsUrl"):
                emails = fetch_json(cfg["emailsUrl"], headers=headers)
                primary = next((e for e in emails if e.get("primary") and e.get("verified")),
                               emails[0] if emails else {})
                email = str(primary.get("email") or "").lower()
            user = upsert_oauth_user(provider,
                                     str(profile.get("sub") or profile.get("id") or ""),
                                     email, clean(profile.get("name") or profile.get("login"), 40))
            token = create_session(user)
            back = env_any("ROWDY_AUTH_REDIRECT")
            if back:
                return self.redirect(back + "#rowdyToken=" + token)
            return self.send_json(200, {"user": public_user(user), "token": token,
                "note": f"Set ROWDY_AUTH_REDIRECT to send people back to the website after {label} sign-in."})
        except Exception as e:
            return self.send_json(502, {"error": f"{label} sign-in failed: {e}"})

    def handle_ws(self, url):
        key = self.headers.get("Sec-WebSocket-Key")
        q = parse_qs(url.query)
        mode = (q.get("mode") or ["adult"])[0]
        if not key or mode not in MODES:
            return self.send_json(400, {"error": "websocket upgrade required"})
        handle = clean((q.get("handle") or ["@me"])[0], 40) or "@me"
        accept = base64.b64encode(hashlib.sha1(
            (key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()
        ).digest()).decode()
        self.wfile.write(
            ("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n"
             "Connection: Upgrade\r\nSec-WebSocket-Accept: " + accept +
             "\r\n\r\n").encode())
        self.wfile.flush()
        client = {"sock": self.connection, "mode": mode, "handle": handle,
                  "lock": threading.Lock()}
        with clients_lock:
            _ws_clients.add(client["sock"])
            _ws_meta[client["sock"]] = client
        ws_send(client, {"type": "hello", "mode": mode, "handle": handle,
                         "online": presence_list(mode),
                         "at": int(time.time() * 1000)})
        broadcast_presence(mode)
        fragments = b""
        try:
            while True:
                head = read_exact(self.connection, 2)
                fin, opcode = head[0] & 0x80, head[0] & 0x0F
                masked, length = head[1] & 0x80, head[1] & 0x7F
                if length == 126:
                    length = struct.unpack(">H", read_exact(self.connection, 2))[0]
                elif length == 127:
                    length = struct.unpack(">Q", read_exact(self.connection, 8))[0]
                if length > 2_000_000:
                    break
                mask = read_exact(self.connection, 4) if masked else b""
                payload = read_exact(self.connection, length) if length else b""
                if masked:
                    payload = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
                if opcode == 8:
                    break
                if opcode == 9:
                    with client["lock"]:
                        self.connection.sendall(bytes([0x8A, 0]))
                    continue
                if opcode in (0, 1):
                    fragments += payload
                    if not fin:
                        continue
                    text, fragments = fragments.decode("utf-8", "replace"), b""
                    try:
                        ws_action(client, json.loads(text))
                    except Exception:
                        ws_send(client, {"type": "error",
                                         "error": "bad realtime message"})
        except Exception:
            pass
        finally:
            with clients_lock:
                _ws_clients.discard(client["sock"])
                _ws_meta.pop(client["sock"], None)
            broadcast_presence(mode)
        self.close_connection = True


    def do_POST(self):
        url = urlparse(self.path)
        b = self.body()
        mode = b.get("mode")

        if url.path == "/api/auth/register":
            name = clean(b.get("name"), 40)
            email = str(b.get("email") or "").strip().lower()
            password = str(b.get("password") or "")
            if not name:
                return self.send_json(422, {"error": "Add your name."})
            if not EMAIL_RE.match(email):
                return self.send_json(422, {"error": "That email does not look right."})
            if len(password) < 8:
                return self.send_json(422, {"error": "Password needs 8+ characters."})
            account_type = "kids" if b.get("accountType") == "kids" else "adult"
            kid_name = clean(b.get("kidName"), 40)
            parent_pin = str(b.get("parentPin") or "")
            if account_type == "kids" and not kid_name:
                return self.send_json(422, {"error": "Add the kid display name."})
            if account_type == "kids" and not re.fullmatch(r"\d{4,8}", parent_pin):
                return self.send_json(422, {"error": "Parent PIN needs 4-8 digits."})
            if any(u["email"] == email for u in store["users"]):
                return self.send_json(409, {"error": "That email already has an account. Sign in instead."})
            user = {"id": make_id("user"), "name": name, "email": email,
                    "handle": make_handle(email, name),
                    "passwordHash": hash_password(password),
                    "providers": ["email"], "oauth": {},
                    "accountType": account_type,
                    "kidName": kid_name if account_type == "kids" else "",
                    "parentPinHash": hash_password(parent_pin) if account_type == "kids" else None,
                    "createdAt": int(time.time() * 1000)}
            store["users"].append(user)
            return self.send_json(201, {"user": public_user(user),
                                        "token": create_session(user)})
        if url.path == "/api/auth/login":
            ident = str(b.get("email") or b.get("identifier") or "").strip().lower()
            user = next((u for u in store["users"] if u["email"] == ident or
                         str(u.get("handle") or "").lower() in (ident, "@" + ident) or
                         str(u.get("name") or "").lower() == ident), None)
            if not user or not user.get("passwordHash") or \
                    not check_password(b.get("password") or "", user["passwordHash"]):
                return self.send_json(401, {"error": "Username/email or password is wrong."})
            return self.send_json(200, {"user": public_user(user),
                                        "token": create_session(user)})
        if url.path == "/api/auth/logout":
            m = re.match(r"^Bearer\s+(.+)$", self.headers.get("Authorization") or "", re.I)
            if m:
                store["sessions"].pop(m.group(1).strip(), None)
            return self.send_json(200, {"ok": True})
        if url.path == "/api/posts":
            if mode not in MODES:
                return self.send_json(400, {"error": "mode must be kids or adult"})
            v = validate_post(mode, b.get("text"), bool(b.get("photo")))
            if not v["ok"]:
                return self.send_json(422, {"error": v["reason"]})
            post = {"id": make_id("post"), "mode": mode,
                    "author": clean(b.get("author"), 40) or "Anonymous",
                    "text": v["body"], "photo": b.get("photo"),
                    "tags": v["tags"], "likes": [], "reposts": [],
                    "comments": [], "createdAt": int(time.time() * 1000),
                    "sample": False}
            if re.match(r"^[\w-]{3,80}$", str(b.get("id") or "")) and \
                    all(x["id"] != b["id"] for x in store["posts"]):
                post["id"] = b["id"]
            store["posts"].insert(0, post)
            broadcast("post.created", mode, {"post": post})
            return self.send_json(201, {"post": post})
        m = re.match(r"^/api/posts/([\w-]+)/(like|repost|comments)$", url.path)
        if m:
            post = next((p for p in store["posts"] if p["id"] == m.group(1)), None)
            if not post:
                return self.send_json(404, {"error": "post not found"})
            action = m.group(2)
            if action in ("like", "repost"):
                key = "likes" if action == "like" else "reposts"
                handle = clean(b.get("handle"), 40) or "@me"
                if handle in post[key]:
                    post[key].remove(handle)
                else:
                    post[key].append(handle)
                broadcast("post." + action, post["mode"],
                          {"postId": post["id"], "handle": handle,
                           "liked" if action == "like" else "reposted":
                           handle in post[key], key: len(post[key])})
                return self.send_json(200, {key: len(post[key])})
            text = clean(b.get("text"), 240)
            if not text:
                return self.send_json(422, {"error": "Write a comment first."})
            if post["mode"] == "kids":
                if not store["parental"]["commentsOn"]:
                    return self.send_json(403, {"error": "Comments are turned off by a parent."})
                if blocked(text):
                    return self.send_json(422, {"error": "Kids Safe blocked some words."})
            comment = {"id": make_id("c"),
                       "author": clean(b.get("author"), 40) or "Anonymous",
                       "text": text, "createdAt": int(time.time() * 1000)}
            post["comments"].append(comment)
            broadcast("post.comment", post["mode"],
                      {"postId": post["id"], "comment": comment})
            return self.send_json(201, {"comment": comment})
        if url.path == "/api/parental":
            if isinstance(b.get("approvedContacts"), list):
                store["parental"]["approvedContacts"] = [
                    clean(x, 40) for x in b["approvedContacts"]]
            if isinstance(b.get("commentsOn"), bool):
                store["parental"]["commentsOn"] = b["commentsOn"]
            return self.send_json(200, {"parental": store["parental"]})
        if url.path == "/api/messages":
            if mode not in MODES:
                return self.send_json(400, {"error": "mode must be kids or adult"})
            gate = can_dm(mode, clean(b.get("to"), 40),
                          store["parental"]["approvedContacts"])
            if not gate["ok"]:
                return self.send_json(403, {"error": gate["reason"]})
            text = clean(b.get("text"))
            if mode == "kids" and blocked(text):
                return self.send_json(422, {"error": "Kids Safe blocked some words."})
            msg = {"id": make_id("msg"), "mode": mode,
                   "from": clean(b.get("from"), 40), "to": clean(b.get("to"), 40),
                   "text": text, "createdAt": int(time.time() * 1000)}
            if re.match(r"^[\w-]{3,80}$", str(b.get("id") or "")):
                msg["id"] = b["id"]
            store["threads"].append(msg)
            broadcast_message(msg)
            return self.send_json(201, {"message": msg})
        if url.path == "/api/follow":
            if mode == "kids":
                approved = [a.lower() for a in store["parental"]["approvedContacts"]]
                if clean(b.get("author"), 40).lower() not in approved:
                    return self.send_json(
                        403, {"error": "Kids Safe: a parent must approve who you follow."})
            return self.send_json(200, {"ok": True})
        if url.path in ("/api/stories", "/api/reels"):
            if mode not in MODES:
                return self.send_json(400, {"error": "mode must be kids or adult"})
            key = url.path.split("/")[-1]
            text = clean(b.get("text") or b.get("caption"), 150)
            if mode == "kids" and blocked(text):
                return self.send_json(422, {"error": "Kids Safe blocked some words."})
            item = {"id": make_id(key[:-1]), "mode": mode,
                    "author": clean(b.get("author"), 40) or "Anonymous",
                    "text": text, "caption": text, "likes": [], "comments": [],
                    "createdAt": int(time.time() * 1000), "sample": False}
            if re.match(r"^[\w-]{3,80}$", str(b.get("id") or "")):
                item["id"] = b["id"]
            store[key].insert(0, item)
            broadcast(key[:-1] + ".created", mode, {key[:-1]: item})
            return self.send_json(201, {key[:-1]: item})
        return self.send_json(404, {"error": "not found"})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8798"))
    print(f"Rowdy Social Python backend on http://localhost:{port}/health")
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()

#!/usr/bin/env python3
"""Rowdy Social backend API in Python (Instagram's backend is Python).

Same routes and Kids Safe rules as backend/server.js (Node), so the
website/app can connect to either one — see the Languages page.
Zero dependencies (standard library only). In-memory store for
development: a public launch needs a database, sign-in, age checks
and moderation (see docs/SAFETY.md).

Run:  python3 backend-python/server.py     (PORT env, default 8798)
"""
import json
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
         "parental": {"approvedContacts": [], "commentsOn": True}}
_counter = [0]


def clean(s, max_len=500):
    return " ".join(str(s or "").split())[:max_len]


def make_id(prefix):
    _counter[0] += 1
    return f"{prefix}_{int(time.time()*1000):x}{_counter[0]:x}"


def blocked(text):
    low = " " + (text or "").lower() + " "
    return [w for w in KIDS_BLOCKED if w in low]


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):  # quiet
        pass

    def send_json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET,POST,DELETE,OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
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
        q = parse_qs(url.query)
        mode = (q.get("mode") or ["adult"])[0]
        if url.path == "/health":
            return self.send_json(200, {"ok": True, "app": "rowdy-social",
                                        "backend": "python", "modes": list(MODES),
                                        "posts": len(store["posts"]),
                                        "storage": "memory (dev)"})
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

    def do_POST(self):
        url = urlparse(self.path)
        b = self.body()
        mode = b.get("mode")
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
            store["posts"].insert(0, post)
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
            store["threads"].append(msg)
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
            store[key].insert(0, item)
            return self.send_json(201, {key[:-1]: item})
        return self.send_json(404, {"error": "not found"})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8798"))
    print(f"Rowdy Social Python backend on http://localhost:{port}/health")
    ThreadingHTTPServer(("0.0.0.0", port), Handler).serve_forever()

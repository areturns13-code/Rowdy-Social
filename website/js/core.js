/* Rowdy Social shared core — TypeScript source (original code).
   This is the source of truth: `npm run build:website` compiles it to
   website/js/core.js (browser) and copies it to shared/core.js, which the
   Expo app, the Node backend and the tests use. Kids Safe and Adult are
   separate modes with separate data and rules. */
(function () {
    'use strict';
    const MODES = ['kids', 'adult'];
    const MAX_POST_CHARS = 500; // short text posts, X-style
    const MAX_COMMENT_CHARS = 240;
    const MAX_STORY_CHARS = 120;
    const MAX_REEL_CAPTION = 150;
    // Small built-in blocklist for Kids Safe comments/posts. A real launch
    // needs a proper moderation service; this is a first local filter only.
    const KIDS_BLOCKED = ['damn', 'hell', 'stupid', 'idiot', 'hate you', 'kill',
        'address', 'phone number', 'meet me', 'secret chat', 'send pic'];
    function isMode(m) { return MODES.indexOf(m) !== -1; }
    function cleanText(s, max) {
        return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max || MAX_POST_CHARS);
    }
    function containsBlocked(text) {
        const t = ' ' + String(text || '').toLowerCase() + ' ';
        return KIDS_BLOCKED.filter((w) => t.indexOf(w) !== -1);
    }
    function filterKidsText(text) {
        let out = String(text || '');
        KIDS_BLOCKED.forEach((w) => {
            out = out.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '***');
        });
        return out;
    }
    function hashtags(text) {
        const found = String(text || '').match(/#[a-zA-Z0-9_]+/g) || [];
        return found.map((h) => h.toLowerCase())
            .filter((h, i, a) => a.indexOf(h) === i);
    }
    /* Permission rules — the heart of Kids Safe mode. */
    function canDM(ctx, toHandle) {
        if (!ctx || !isMode(ctx.mode))
            return { ok: false, reason: 'Pick Kids Safe or Adult mode first.' };
        if (ctx.mode === 'kids') {
            const approved = (ctx.approvedContacts || []).map((h) => String(h).toLowerCase());
            if (approved.indexOf(String(toHandle || '').toLowerCase()) === -1) {
                return { ok: false, reason: 'Kids Safe: no messages with strangers. A parent must approve this contact first.' };
            }
            return { ok: true, reason: 'Parent-approved contact.' };
        }
        return { ok: true, reason: 'Adult mode.' };
    }
    function canFollow(ctx, handle) {
        if (ctx && ctx.mode === 'kids') {
            const approved = (ctx.approvedContacts || []).map((h) => String(h).toLowerCase());
            if (approved.indexOf(String(handle || '').toLowerCase()) === -1) {
                return { ok: false, reason: 'Kids Safe: a parent must approve who you follow.' };
            }
        }
        return { ok: true, reason: 'OK' };
    }
    function canComment(ctx) {
        if (ctx && ctx.mode === 'kids' && ctx.commentsOn === false) {
            return { ok: false, reason: 'Comments are turned off by a parent.' };
        }
        return { ok: true, reason: 'OK' };
    }
    function validatePost(mode, text, hasPhoto) {
        const body = cleanText(text, MAX_POST_CHARS);
        if (!body && !hasPhoto)
            return { ok: false, reason: 'Write something or add a photo.' };
        if (mode === 'kids') {
            const bad = containsBlocked(body);
            if (bad.length)
                return { ok: false, reason: 'Kids Safe blocked some words. Try nicer words.' };
            if (/https?:\/\//i.test(body))
                return { ok: false, reason: 'Kids Safe: no outside links in posts.' };
        }
        return { ok: true, body: body, tags: hashtags(body) };
    }
    function validateComment(mode, text) {
        const body = cleanText(text, MAX_COMMENT_CHARS);
        if (!body)
            return { ok: false, reason: 'Write a comment first.' };
        if (mode === 'kids' && containsBlocked(body).length) {
            return { ok: false, reason: 'Kids Safe blocked some words. Try nicer words.' };
        }
        return { ok: true, body: body };
    }
    function makeId(prefix, now, rand) {
        return prefix + '_' + (now || Date.now()).toString(36) +
            Math.floor((rand == null ? Math.random() : rand) * 1e6).toString(36);
    }
    function newPost(mode, author, text, photo, now) {
        const v = validatePost(mode, text, !!photo);
        if (!v.ok)
            return v;
        return { ok: true, post: {
                id: makeId('post', now), mode: mode, author: author, text: v.body,
                photo: photo || null, tags: v.tags, likes: [], reposts: [], comments: [],
                createdAt: now || Date.now(), sample: false
            } };
    }
    function toggleLike(post, handle) {
        const i = post.likes.indexOf(handle);
        if (i === -1)
            post.likes.push(handle);
        else
            post.likes.splice(i, 1);
        return post.likes.length;
    }
    function toggleRepost(post, handle) {
        post.reposts = post.reposts || [];
        const i = post.reposts.indexOf(handle);
        if (i === -1)
            post.reposts.push(handle);
        else
            post.reposts.splice(i, 1);
        return post.reposts.length;
    }
    function addComment(post, mode, author, text, now) {
        const v = validateComment(mode, text);
        if (!v.ok)
            return v;
        const c = { id: makeId('c', now), author: author, text: v.body, createdAt: now || Date.now() };
        post.comments.push(c);
        return { ok: true, comment: c };
    }
    function feedForMode(posts, mode, query) {
        const q = String(query || '').toLowerCase();
        return (posts || []).filter((p) => p.mode === mode)
            .filter((p) => !q || (p.text + ' ' + p.author + ' ' + (p.tags || []).join(' '))
            .toLowerCase().indexOf(q) !== -1)
            .sort((a, b) => b.createdAt - a.createdAt);
    }
    /* Parental PIN: stored only as a simple hash on the device.
       This is a local gate, not account security. */
    function hashPin(pin) {
        let h = 5381;
        const s = 'rowdy:' + String(pin || '');
        for (let i = 0; i < s.length; i++)
            h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
        return 'pin_' + h.toString(36);
    }
    function checkPin(pin, storedHash) {
        return !!storedHash && hashPin(pin) === storedHash;
    }
    function screenTimeLeft(startedAt, limitMinutes, now) {
        if (!limitMinutes)
            return { limited: false, leftMinutes: null, over: false };
        const used = ((now || Date.now()) - startedAt) / 60000;
        const left = Math.max(0, Math.round(limitMinutes - used));
        return { limited: true, leftMinutes: left, over: used >= limitMinutes };
    }
    const api = {
        MODES: MODES, MAX_POST_CHARS: MAX_POST_CHARS,
        MAX_COMMENT_CHARS: MAX_COMMENT_CHARS, MAX_STORY_CHARS: MAX_STORY_CHARS,
        MAX_REEL_CAPTION: MAX_REEL_CAPTION, KIDS_BLOCKED: KIDS_BLOCKED,
        isMode: isMode, cleanText: cleanText, containsBlocked: containsBlocked,
        filterKidsText: filterKidsText, hashtags: hashtags,
        canDM: canDM, canFollow: canFollow, canComment: canComment,
        validatePost: validatePost, validateComment: validateComment,
        makeId: makeId, newPost: newPost, toggleLike: toggleLike, toggleRepost: toggleRepost,
        addComment: addComment, feedForMode: feedForMode,
        hashPin: hashPin, checkPin: checkPin, screenTimeLeft: screenTimeLeft
    };
    if (typeof module === 'object' && module)
        module.exports = api;
    globalThis.RowdyCore = api;
})();

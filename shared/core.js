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
    /* ---------- search engine ----------
       One ranked search over posts, videos/reels, people and hashtags.
       Mode-scoped: Kids Safe search only ever sees Kids Safe content.
       Ranking: exact hashtag / name match > word match > substring,
       plus likes/comments/reposts and a small recency boost.
       Empty query = trending (hashtags by count, content by engagement). */
    const SEARCH_TYPES = ['all', 'posts', 'videos', 'reels', 'people', 'hashtags'];
    function searchTokens(query) {
        return String(query || '').toLowerCase().split(/[^a-z0-9_#@]+/)
            .map((t) => t.replace(/^@/, '')).filter(Boolean);
    }
    function textScore(haystack, tokens, weight) {
        const h = ' ' + haystack.toLowerCase() + ' ';
        let score = 0;
        tokens.forEach((t) => {
            const bare = t.replace(/^#/, '');
            if (!bare)
                return;
            if (h.indexOf('#' + bare + ' ') !== -1)
                score += 40 * weight;
            else if (h.indexOf(' ' + bare + ' ') !== -1)
                score += 25 * weight;
            else if (h.indexOf(bare) !== -1)
                score += 10 * weight;
        });
        return score;
    }
    function engagementScore(likes, comments, reposts, createdAt) {
        const ageHours = Math.max(0, (Date.now() - (createdAt || 0)) / 3600000);
        return likes * 3 + comments * 2 + reposts * 2 + Math.max(0, 12 - ageHours / 24);
    }
    function searchAll(data, query, options) {
        const opts = options || {};
        const mode = isMode(data && data.mode) ? data.mode : 'adult';
        const type = SEARCH_TYPES.indexOf(String(opts.type || 'all')) !== -1 ? String(opts.type || 'all') : 'all';
        const sort = ['top', 'recent', 'liked'].indexOf(String(opts.sort || 'top')) !== -1 ? String(opts.sort || 'top') : 'top';
        const limit = Math.max(1, Math.min(100, opts.limit || 50));
        const q = cleanText(query, 120);
        const tokens = searchTokens(q);
        const following = (data.following || []).map((f) => String(f).toLowerCase());
        const scoredPosts = (data.posts || []).filter((p) => p.mode === mode)
            .map((p) => ({ item: p,
            score: textScore(p.text + ' ' + (p.tags || []).join(' '), tokens, 1) +
                textScore(p.author, tokens, 1.5) +
                engagementScore((p.likes || []).length, (p.comments || []).length, (p.reposts || []).length, p.createdAt) }))
            .filter((x) => !tokens.length || x.score > engagementScore((x.item.likes || []).length, (x.item.comments || []).length, (x.item.reposts || []).length, x.item.createdAt));
        const scoredReels = (data.reels || []).filter((r) => !r.mode || r.mode === mode)
            .map((r) => ({ item: r,
            score: textScore(r.caption + ' ' + (r.tags || hashtags(r.caption)).join(' '), tokens, 1) +
                textScore(r.author, tokens, 1.5) +
                engagementScore((r.likes || []).length, (r.comments || []).length, 0, r.createdAt || 0) }))
            .filter((x) => !tokens.length || x.score > engagementScore((x.item.likes || []).length, (x.item.comments || []).length, 0, x.item.createdAt || 0));
        function sortScored(list, created, likes) {
            return list.sort((a, b) => sort === 'recent'
                ? created(b) - created(a)
                : sort === 'liked' ? (likes(b) - likes(a)) || (b.score - a.score)
                    : (b.score - a.score) || (created(b) - created(a)));
        }
        sortScored(scoredPosts, (x) => x.item.createdAt, (x) => (x.item.likes || []).length);
        sortScored(scoredReels, (x) => x.item.createdAt || 0, (x) => (x.item.likes || []).length);
        // People: profile + supplied people + authors seen in this mode.
        const peopleMap = {};
        function addPerson(name, handle, bio, sample) {
            const key = name.toLowerCase();
            if (!peopleMap[key])
                peopleMap[key] = { name: name,
                    handle: handle || '@' + name.toLowerCase().replace(/[^a-z0-9_]+/g, ''),
                    bio: bio || '', sample: !!sample, posts: 0, reels: 0,
                    following: following.indexOf(key) !== -1, score: 0 };
            return peopleMap[key];
        }
        if (data.profile)
            addPerson(data.profile.name, data.profile.handle || '', data.profile.bio || '', !!data.profile.sample);
        (data.people || []).forEach((p) => addPerson(p.name, p.handle || '', p.bio || '', !!p.sample));
        (data.posts || []).filter((p) => p.mode === mode)
            .forEach((p) => { addPerson(p.author, '', '', p.sample).posts++; });
        (data.reels || []).filter((r) => !r.mode || r.mode === mode)
            .forEach((r) => { addPerson(r.author, '', '', !!r.sample).reels++; });
        // People who authored matching content count as people results too.
        const matchedAuthors = {};
        if (tokens.length) {
            scoredPosts.forEach((x) => { matchedAuthors[x.item.author.toLowerCase()] = true; });
            scoredReels.forEach((x) => { matchedAuthors[x.item.author.toLowerCase()] = true; });
        }
        const people = Object.keys(peopleMap).map((k) => peopleMap[k])
            .map((p) => {
            p.score = textScore(p.name + ' ' + p.handle + ' ' + p.bio, tokens, 2) +
                (matchedAuthors[p.name.toLowerCase()] ? 15 : 0) +
                p.posts * 2 + p.reels * 2 + (p.following ? 5 : 0);
            return p;
        })
            .filter((p) => !tokens.length ||
            textScore(p.name + ' ' + p.handle + ' ' + p.bio, tokens, 1) > 0 ||
            matchedAuthors[p.name.toLowerCase()])
            .sort((a, b) => b.score - a.score);
        // Hashtags across posts + reels in this mode.
        const tagMap = {};
        function addTag(tag, kind) {
            const t = tag.toLowerCase();
            if (!tagMap[t])
                tagMap[t] = { tag: t, posts: 0, reels: 0, count: 0, score: 0 };
            if (kind === 'post')
                tagMap[t].posts++;
            else
                tagMap[t].reels++;
            tagMap[t].count++;
        }
        (data.posts || []).filter((p) => p.mode === mode)
            .forEach((p) => (p.tags || hashtags(p.text)).forEach((t) => addTag(t, 'post')));
        (data.reels || []).filter((r) => !r.mode || r.mode === mode)
            .forEach((r) => (r.tags || hashtags(r.caption)).forEach((t) => addTag(t, 'reel')));
        const tags = Object.keys(tagMap).map((k) => tagMap[k])
            .map((t) => { t.score = textScore(t.tag, tokens, 2) + t.count * 5; return t; })
            .filter((t) => !tokens.length || textScore(t.tag, tokens, 1) > 0)
            .sort((a, b) => b.score - a.score);
        const posts = scoredPosts.slice(0, limit).map((x) => x.item);
        const reels = scoredReels.slice(0, limit).map((x) => x.item);
        const counts = { posts: scoredPosts.length, videos: scoredReels.length,
            reels: scoredReels.length, people: people.length, hashtags: tags.length,
            all: scoredPosts.length + scoredReels.length + people.length + tags.length };
        return { query: q, mode: mode, type: type, sort: sort, counts: counts,
            posts: type === 'all' || type === 'posts' ? posts : [],
            videos: type === 'all' || type === 'videos' || type === 'reels' ? reels : [],
            reels: type === 'all' || type === 'videos' || type === 'reels' ? reels : [],
            people: type === 'all' || type === 'people' ? people.slice(0, limit) : [],
            hashtags: type === 'all' || type === 'hashtags' ? tags.slice(0, limit) : [] };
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
        addComment: addComment, feedForMode: feedForMode, searchAll: searchAll,
        SEARCH_TYPES: SEARCH_TYPES,
        hashPin: hashPin, checkPin: checkPin, screenTimeLeft: screenTimeLeft
    };
    if (typeof module === 'object' && module)
        module.exports = api;
    globalThis.RowdyCore = api;
})();

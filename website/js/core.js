/* Rowdy Social shared core — original code.
   Used by the website, the Expo app, the backend API and the tests.
   Kids Safe and Adult are separate modes with separate data and rules. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RowdyCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MODES = ['kids', 'adult'];
  var MAX_POST_CHARS = 500;      // short text posts, X-style
  var MAX_COMMENT_CHARS = 240;
  var MAX_STORY_CHARS = 120;
  var MAX_REEL_CAPTION = 150;

  // Small built-in blocklist for Kids Safe comments/posts. A real launch
  // needs a proper moderation service; this is a first local filter only.
  var KIDS_BLOCKED = ['damn', 'hell', 'stupid', 'idiot', 'hate you', 'kill',
    'address', 'phone number', 'meet me', 'secret chat', 'send pic'];

  function isMode(m) { return MODES.indexOf(m) !== -1; }

  function cleanText(s, max) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max || MAX_POST_CHARS);
  }

  function containsBlocked(text) {
    var t = ' ' + String(text || '').toLowerCase() + ' ';
    return KIDS_BLOCKED.filter(function (w) { return t.indexOf(w) !== -1; });
  }

  function filterKidsText(text) {
    var out = String(text || '');
    KIDS_BLOCKED.forEach(function (w) {
      out = out.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '***');
    });
    return out;
  }

  function hashtags(text) {
    var found = String(text || '').match(/#[a-zA-Z0-9_]+/g) || [];
    return found.map(function (h) { return h.toLowerCase(); })
      .filter(function (h, i, a) { return a.indexOf(h) === i; });
  }

  /* Permission rules — the heart of Kids Safe mode.
     ctx: { mode, approvedContacts:[handles], commentsOn:bool, isPrivate:bool } */
  function canDM(ctx, toHandle) {
    if (!ctx || !isMode(ctx.mode)) return { ok: false, reason: 'Pick Kids Safe or Adult mode first.' };
    if (ctx.mode === 'kids') {
      var approved = (ctx.approvedContacts || []).map(function (h) { return String(h).toLowerCase(); });
      if (approved.indexOf(String(toHandle || '').toLowerCase()) === -1) {
        return { ok: false, reason: 'Kids Safe: no messages with strangers. A parent must approve this contact first.' };
      }
      return { ok: true, reason: 'Parent-approved contact.' };
    }
    return { ok: true, reason: 'Adult mode.' };
  }

  function canFollow(ctx, handle) {
    if (ctx && ctx.mode === 'kids') {
      var approved = (ctx.approvedContacts || []).map(function (h) { return String(h).toLowerCase(); });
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
    var body = cleanText(text, MAX_POST_CHARS);
    if (!body && !hasPhoto) return { ok: false, reason: 'Write something or add a photo.' };
    if (mode === 'kids') {
      var bad = containsBlocked(body);
      if (bad.length) return { ok: false, reason: 'Kids Safe blocked some words. Try nicer words.' };
      if (/https?:\/\//i.test(body)) return { ok: false, reason: 'Kids Safe: no outside links in posts.' };
    }
    return { ok: true, body: body, tags: hashtags(body) };
  }

  function validateComment(mode, text) {
    var body = cleanText(text, MAX_COMMENT_CHARS);
    if (!body) return { ok: false, reason: 'Write a comment first.' };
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
    var v = validatePost(mode, text, !!photo);
    if (!v.ok) return v;
    return { ok: true, post: {
      id: makeId('post', now), mode: mode, author: author, text: v.body,
      photo: photo || null, tags: v.tags, likes: [], reposts: [], comments: [],
      createdAt: now || Date.now(), sample: false } };
  }

  function toggleLike(post, handle) {
    var i = post.likes.indexOf(handle);
    if (i === -1) post.likes.push(handle); else post.likes.splice(i, 1);
    return post.likes.length;
  }

  function toggleRepost(post, handle) {
    post.reposts = post.reposts || [];
    var i = post.reposts.indexOf(handle);
    if (i === -1) post.reposts.push(handle); else post.reposts.splice(i, 1);
    return post.reposts.length;
  }

  function addComment(post, mode, author, text, now) {
    var v = validateComment(mode, text);
    if (!v.ok) return v;
    var c = { id: makeId('c', now), author: author, text: v.body, createdAt: now || Date.now() };
    post.comments.push(c);
    return { ok: true, comment: c };
  }

  function feedForMode(posts, mode, query) {
    var q = String(query || '').toLowerCase();
    return (posts || []).filter(function (p) { return p.mode === mode; })
      .filter(function (p) {
        return !q || (p.text + ' ' + p.author + ' ' + (p.tags || []).join(' '))
          .toLowerCase().indexOf(q) !== -1;
      })
      .sort(function (a, b) { return b.createdAt - a.createdAt; });
  }

  /* Parental PIN: stored only as a simple hash on the device.
     This is a local gate, not account security. */
  function hashPin(pin) {
    var h = 5381, s = 'rowdy:' + String(pin || '');
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return 'pin_' + h.toString(36);
  }
  function checkPin(pin, storedHash) {
    return !!storedHash && hashPin(pin) === storedHash;
  }

  function screenTimeLeft(startedAt, limitMinutes, now) {
    if (!limitMinutes) return { limited: false, leftMinutes: null, over: false };
    var used = ((now || Date.now()) - startedAt) / 60000;
    var left = Math.max(0, Math.round(limitMinutes - used));
    return { limited: true, leftMinutes: left, over: used >= limitMinutes };
  }

  return {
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
});

/* Rowdy Social shared core — TypeScript source (original code).
   This is the source of truth: `npm run build:website` compiles it to
   website/js/core.js (browser) and copies it to shared/core.js, which the
   Expo app, the Node backend and the tests use. Kids Safe and Adult are
   separate modes with separate data and rules. */

type Mode = 'kids' | 'adult';

interface PostComment { id: string; author: string; text: string; createdAt: number; }
interface Post {
  id: string; mode: Mode; author: string; text: string;
  photo: string | null; tags: string[]; likes: string[]; reposts: string[];
  comments: PostComment[]; createdAt: number; sample: boolean;
}
interface RuleCtx { mode: Mode; approvedContacts?: string[]; commentsOn?: boolean; isPrivate?: boolean; }
interface RuleResult { ok: boolean; reason: string; }
interface ValidateResult { ok: boolean; reason?: string; body?: string; tags?: string[]; }
interface NewPostResult { ok: boolean; reason?: string; post?: Post; }
interface CommentResult { ok: boolean; reason?: string; comment?: PostComment; }
interface ScreenTime { limited: boolean; leftMinutes: number | null; over: boolean; }

declare const module: { exports: unknown } | undefined;

(function (): void {
  'use strict';

  const MODES: Mode[] = ['kids', 'adult'];
  const MAX_POST_CHARS = 500;      // short text posts, X-style
  const MAX_COMMENT_CHARS = 240;
  const MAX_STORY_CHARS = 120;
  const MAX_REEL_CAPTION = 150;

  // Small built-in blocklist for Kids Safe comments/posts. A real launch
  // needs a proper moderation service; this is a first local filter only.
  const KIDS_BLOCKED: string[] = ['damn', 'hell', 'stupid', 'idiot', 'hate you', 'kill',
    'address', 'phone number', 'meet me', 'secret chat', 'send pic'];

  function isMode(m: unknown): m is Mode { return MODES.indexOf(m as Mode) !== -1; }

  function cleanText(s: unknown, max?: number): string {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max || MAX_POST_CHARS);
  }

  function containsBlocked(text: unknown): string[] {
    const t = ' ' + String(text || '').toLowerCase() + ' ';
    return KIDS_BLOCKED.filter((w: string) => t.indexOf(w) !== -1);
  }

  function filterKidsText(text: unknown): string {
    let out = String(text || '');
    KIDS_BLOCKED.forEach((w: string) => {
      out = out.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '***');
    });
    return out;
  }

  function hashtags(text: unknown): string[] {
    const found = String(text || '').match(/#[a-zA-Z0-9_]+/g) || [];
    return found.map((h: string) => h.toLowerCase())
      .filter((h: string, i: number, a: string[]) => a.indexOf(h) === i);
  }

  /* Permission rules — the heart of Kids Safe mode. */
  function canDM(ctx: RuleCtx | null, toHandle: string): RuleResult {
    if (!ctx || !isMode(ctx.mode)) return { ok: false, reason: 'Pick Kids Safe or Adult mode first.' };
    if (ctx.mode === 'kids') {
      const approved = (ctx.approvedContacts || []).map((h: string) => String(h).toLowerCase());
      if (approved.indexOf(String(toHandle || '').toLowerCase()) === -1) {
        return { ok: false, reason: 'Kids Safe: no messages with strangers. A parent must approve this contact first.' };
      }
      return { ok: true, reason: 'Parent-approved contact.' };
    }
    return { ok: true, reason: 'Adult mode.' };
  }

  function canFollow(ctx: RuleCtx | null, handle: string): RuleResult {
    if (ctx && ctx.mode === 'kids') {
      const approved = (ctx.approvedContacts || []).map((h: string) => String(h).toLowerCase());
      if (approved.indexOf(String(handle || '').toLowerCase()) === -1) {
        return { ok: false, reason: 'Kids Safe: a parent must approve who you follow.' };
      }
    }
    return { ok: true, reason: 'OK' };
  }

  function canComment(ctx: RuleCtx | null): RuleResult {
    if (ctx && ctx.mode === 'kids' && ctx.commentsOn === false) {
      return { ok: false, reason: 'Comments are turned off by a parent.' };
    }
    return { ok: true, reason: 'OK' };
  }

  function validatePost(mode: Mode, text: unknown, hasPhoto: boolean): ValidateResult {
    const body = cleanText(text, MAX_POST_CHARS);
    if (!body && !hasPhoto) return { ok: false, reason: 'Write something or add a photo.' };
    if (mode === 'kids') {
      const bad = containsBlocked(body);
      if (bad.length) return { ok: false, reason: 'Kids Safe blocked some words. Try nicer words.' };
      if (/https?:\/\//i.test(body)) return { ok: false, reason: 'Kids Safe: no outside links in posts.' };
    }
    return { ok: true, body: body, tags: hashtags(body) };
  }

  function validateComment(mode: Mode, text: unknown): ValidateResult {
    const body = cleanText(text, MAX_COMMENT_CHARS);
    if (!body) return { ok: false, reason: 'Write a comment first.' };
    if (mode === 'kids' && containsBlocked(body).length) {
      return { ok: false, reason: 'Kids Safe blocked some words. Try nicer words.' };
    }
    return { ok: true, body: body };
  }

  function makeId(prefix: string, now?: number, rand?: number): string {
    return prefix + '_' + (now || Date.now()).toString(36) +
      Math.floor((rand == null ? Math.random() : rand) * 1e6).toString(36);
  }

  function newPost(mode: Mode, author: string, text: unknown, photo: string | null, now?: number): NewPostResult {
    const v = validatePost(mode, text, !!photo);
    if (!v.ok) return v;
    return { ok: true, post: {
      id: makeId('post', now), mode: mode, author: author, text: v.body as string,
      photo: photo || null, tags: v.tags as string[], likes: [], reposts: [], comments: [],
      createdAt: now || Date.now(), sample: false } };
  }

  function toggleLike(post: Post, handle: string): number {
    const i = post.likes.indexOf(handle);
    if (i === -1) post.likes.push(handle); else post.likes.splice(i, 1);
    return post.likes.length;
  }

  function toggleRepost(post: Post, handle: string): number {
    post.reposts = post.reposts || [];
    const i = post.reposts.indexOf(handle);
    if (i === -1) post.reposts.push(handle); else post.reposts.splice(i, 1);
    return post.reposts.length;
  }

  function addComment(post: Post, mode: Mode, author: string, text: unknown, now?: number): CommentResult {
    const v = validateComment(mode, text);
    if (!v.ok) return v;
    const c: PostComment = { id: makeId('c', now), author: author, text: v.body as string, createdAt: now || Date.now() };
    post.comments.push(c);
    return { ok: true, comment: c };
  }

  function feedForMode(posts: Post[], mode: Mode, query?: string): Post[] {
    const q = String(query || '').toLowerCase();
    return (posts || []).filter((p: Post) => p.mode === mode)
      .filter((p: Post) =>
        !q || (p.text + ' ' + p.author + ' ' + (p.tags || []).join(' '))
          .toLowerCase().indexOf(q) !== -1)
      .sort((a: Post, b: Post) => b.createdAt - a.createdAt);
  }

  /* Parental PIN: stored only as a simple hash on the device.
     This is a local gate, not account security. */
  function hashPin(pin: unknown): string {
    let h = 5381; const s = 'rowdy:' + String(pin || '');
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return 'pin_' + h.toString(36);
  }
  function checkPin(pin: unknown, storedHash: string | null): boolean {
    return !!storedHash && hashPin(pin) === storedHash;
  }

  function screenTimeLeft(startedAt: number, limitMinutes: number, now?: number): ScreenTime {
    if (!limitMinutes) return { limited: false, leftMinutes: null, over: false };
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

  if (typeof module === 'object' && module) module.exports = api;
  (globalThis as unknown as { RowdyCore: typeof api }).RowdyCore = api;
})();

// TypeScript API client (Instagram/X web are React + TypeScript).
export type Mode = "kids" | "adult";
export interface Post { id: string; mode: Mode; author: string; text: string;
  photo?: string | null; tags: string[]; likes: string[]; reposts: string[];
  comments: { id: string; author: string; text: string }[]; createdAt: number; sample?: boolean }
export const MAX_POST_CHARS = 500;
export function hashtags(text: string): string[] {
  return [...new Set((text.match(/#[a-zA-Z0-9_]+/g) ?? []).map((h) => h.toLowerCase()))];
}
export function validatePost(mode: Mode, text: string, hasPhoto = false):
  { ok: true; body: string; tags: string[] } | { ok: false; reason: string } {
  const body = text.replace(/\s+/g, " ").trim().slice(0, MAX_POST_CHARS);
  if (!body && !hasPhoto) return { ok: false, reason: "Write something or add a photo." };
  if (mode === "kids" && /https?:\/\//i.test(body))
    return { ok: false, reason: "Kids Safe: no outside links." };
  return { ok: true, body, tags: hashtags(body) };
}
export async function fetchFeed(baseUrl: string, mode: Mode): Promise<Post[]> {
  const res = await fetch(`${baseUrl}/api/feed?mode=${mode}`);
  if (!res.ok) throw new Error(`feed ${res.status}`);
  const data = (await res.json()) as { posts: Post[] };
  return data.posts.filter((p) => p.mode === mode);
}

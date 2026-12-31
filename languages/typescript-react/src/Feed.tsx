import React, { useState } from "react";
import { Mode, Post, validatePost } from "./api";
// Instagram-layout feed in React: stories row, photo cards, X-style actions.
export function StoriesRow({ stories }: { stories: { id: string; author: string }[] }) {
  return (<div className="stories">{stories.map((s) => (
    <button key={s.id} className="story-ring" aria-label={`Story by ${s.author}`}>
      <span>{s.author.slice(0, 1).toUpperCase()}</span><small>{s.author}</small>
    </button>))}</div>);
}
export function PostCard({ post, onLike, onRepost }:
  { post: Post; onLike: (id: string) => void; onRepost: (id: string) => void }) {
  return (<article className="post-card">
    <header><strong>@{post.author}</strong>{post.sample && <em> SAMPLE</em>}</header>
    {post.photo && <img src={post.photo} alt="" />}
    <p>{post.text}</p>
    <footer>
      <button onClick={() => onLike(post.id)}>♥ {post.likes.length}</button>
      <button onClick={() => onRepost(post.id)}>🔁 {post.reposts.length}</button>
      <span>💬 {post.comments.length}</span>
    </footer></article>);
}
export function Composer({ mode, onPost }: { mode: Mode; onPost: (text: string) => void }) {
  const [text, setText] = useState(""); const [error, setError] = useState("");
  return (<form onSubmit={(e) => { e.preventDefault();
      const v = validatePost(mode, text);
      if (!v.ok) { setError(v.reason); return; }
      onPost(v.body); setText(""); setError(""); }}>
    <textarea value={text} maxLength={500} onChange={(e) => setText(e.target.value)}
      placeholder={mode === "kids" ? "Share something kind…" : "What's happening?"} />
    <span>{500 - text.length}</span>{error && <p role="alert">{error}</p>}
    <button type="submit">Post</button></form>);
}

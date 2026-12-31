// GraphQL resolvers wired to the same rules as shared/core.js.
// Run with any GraphQL server (Apollo/Yoga) in front of backend/server.js data.
type Mode = "kids" | "adult";
interface Ctx { approvedContacts: string[] }
const MAX_POST_CHARS = 500;
export const resolvers = {
  Query: {
    feed: (_: unknown, args: { mode: Mode }, ctx: Ctx & { posts: any[] }) =>
      ctx.posts.filter((p) => p.mode === args.mode.toLowerCase()),
  },
  Mutation: {
    createPost: (_: unknown, args: { mode: Mode; text: string }) => {
      const body = args.text.trim().slice(0, MAX_POST_CHARS);
      if (!body) throw new Error("Write something first.");
      if (args.mode === "kids" && /https?:\/\//i.test(body))
        throw new Error("Kids Safe: no outside links.");
      return { id: `post_${Date.now().toString(36)}`, mode: args.mode, text: body,
               tags: [...new Set((body.match(/#[a-zA-Z0-9_]+/g) ?? []).map((h) => h.toLowerCase()))],
               likeCount: 0, repostCount: 0, comments: [], sample: false };
    },
    sendMessage: (_: unknown, args: { mode: Mode; toHandle: string }, ctx: Ctx) => {
      if (args.mode === "kids" &&
          !ctx.approvedContacts.some((h) => h.toLowerCase() === args.toHandle.toLowerCase()))
        throw new Error("Kids Safe: no messages with strangers.");
      return true;
    },
  },
};

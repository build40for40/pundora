import type { RawMessage } from "./whatsapp.ts";
import type { MediaType } from "./types.ts";

type SlackFile = { name?: string; title?: string; mimetype?: string; filetype?: string };
type SlackMessage = {
  type?: string;
  subtype?: string;
  ts?: string;
  user?: string;
  user_name?: string;
  username?: string;
  user_profile?: { real_name?: string; first_name?: string; display_name?: string; name?: string };
  text?: string;
  thread_ts?: string;
  parent_user_id?: string;
  reactions?: { name: string; count?: number; users?: string[] }[];
  files?: SlackFile[];
  edited?: unknown;
  attachments?: { from_url?: string; original_url?: string }[];
};
type SlackUser = { id: string; name?: string; real_name?: string; profile?: { real_name?: string; first_name?: string; display_name?: string } };

const REACTIONS: Record<string, string> = {
  joy: "😂",
  rolling_on_the_floor_laughing: "🤣",
  laughing: "😆",
  satisfied: "😆",
  "+1": "👍",
  thumbsup: "👍",
  heart: "❤️",
  fire: "🔥",
  clap: "👏",
  raised_hands: "🙌",
  tada: "🎉",
  eyes: "👀",
  pray: "🙏",
  "100": "💯",
  white_check_mark: "✅",
  sob: "😭",
  smile: "😄",
  grinning: "😀",
  thinking_face: "🤔",
  skull: "💀",
};

export function looksLikeSlack(value: unknown): boolean {
  return Array.isArray(value) && value.some((m) => m && typeof m === "object" && "ts" in m && ("text" in m || "subtype" in m));
}

/** Parses one Slack channel export: either an array of messages, or the per-day files of a channel joined together. */
export function parseSlack(messages: SlackMessage[], users: SlackUser[] = []): RawMessage[] {
  const names = new Map<string, string>();
  for (const u of users) names.set(u.id, u.profile?.real_name || u.real_name || u.profile?.display_name || u.name || u.id);
  for (const m of messages) {
    if (m.user && !names.has(m.user)) {
      const name = m.user_profile?.real_name || m.user_profile?.display_name || m.user_profile?.name || m.user_name || m.username;
      if (name) names.set(m.user, name);
    }
  }
  const who = (id?: string) => (id ? (names.get(id) ?? id) : null);
  const out: RawMessage[] = [];

  for (const m of messages) {
    if (!m.ts || (m.type && m.type !== "message")) continue;
    const date = new Date(Number.parseFloat(m.ts) * 1000);
    const author = who(m.user) ?? m.username ?? m.user_name ?? null;
    const text = cleanText(m.text ?? "", who);
    const key = m.ts;
    const threadKey = m.thread_ts;
    const replyTo = m.thread_ts && m.thread_ts !== m.ts ? m.thread_ts : undefined;

    if (m.subtype === "channel_join") {
      out.push({ date, author: null, text, media: [], deleted: false, edited: false, system: { kind: "join", subject: author ?? undefined }, key });
      continue;
    }
    if (m.subtype === "channel_leave") {
      const removed = /was removed|removed from/i.test(text);
      out.push({ date, author: null, text, media: [], deleted: false, edited: false, system: { kind: removed ? "removed" : "leave", subject: author ?? undefined }, key });
      continue;
    }
    if (m.subtype && /^(channel_(topic|purpose|name|archive|unarchive)|pinned_item|bot_add|group_)/.test(m.subtype)) {
      out.push({ date, author: null, text, media: [], deleted: false, edited: false, system: { kind: m.subtype === "pinned_item" ? "pin" : "admin" }, key });
      continue;
    }
    if (m.subtype === "tombstone" || m.subtype === "message_deleted") {
      out.push({ date, author, text: "", media: [], deleted: true, edited: false, key, threadKey, replyTo });
      continue;
    }

    const media: RawMessage["media"] = [];
    for (const f of m.files ?? []) media.push({ type: mediaFromMime(f), name: f.name ?? f.title });
    for (const url of text.match(/https?:\/\/[^\s>|]+/gi) ?? []) media.push({ type: "link", name: url });
    const reactions = (m.reactions ?? []).map((r) => ({
      emoji: REACTIONS[r.name.split("::")[0]] ?? `:${r.name}:`,
      count: r.count ?? r.users?.length ?? 1,
    }));
    out.push({
      date,
      author,
      text,
      media,
      deleted: false,
      edited: Boolean(m.edited),
      reactions: reactions.length ? reactions : undefined,
      key,
      threadKey,
      replyTo,
    });
  }
  return out;
}

function cleanText(text: string, who: (id?: string) => string | null): string {
  return text
    .replace(/<@([A-Z0-9]+)(?:\|[^>]+)?>/g, (_, id: string) => `@${who(id) ?? "someone"}`)
    .replace(/<#[A-Z0-9]+\|([^>]+)>/g, "#$1")
    .replace(/<!(here|channel|everyone)>/g, "@$1")
    .replace(/<(https?:\/\/[^|>]+)\|[^>]+>/g, "$1")
    .replace(/<(https?:\/\/[^>]+)>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

function mediaFromMime(f: SlackFile): MediaType {
  const t = `${f.mimetype ?? ""} ${f.filetype ?? ""} ${f.name ?? ""}`.toLowerCase();
  if (t.includes("gif")) return "gif";
  if (t.includes("image")) return "image";
  if (t.includes("video")) return "video";
  if (t.includes("audio")) return "audio";
  return "document";
}

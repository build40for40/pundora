import { strFromU8, unzipSync } from "fflate";
import { looksLikeSlack, parseSlack } from "./slack.ts";
import type { Chat, ChatSource, Message, Period, SystemEvent } from "./types.ts";
import { looksLikeWhatsApp, parseWhatsApp, type RawMessage } from "./whatsapp.ts";
import { periodFor, yearWindow } from "./window.ts";

export const MAX_EXPORT_BYTES = 20 * 1024 * 1024;

export class UnreadableExport extends Error {}

export type Ingested = { chat: Chat; period: Period; removed: string[] };

/** Reads an export (.txt, .zip or Slack .json), keeps this year so far (from 1 January; the year before in early January) and cuts every name to a first name. */
export function ingest(bytes: Uint8Array, filename = ""): Ingested {
  const { raw, source } = readExport(bytes, filename);
  return normalise(raw, source);
}

function readExport(bytes: Uint8Array, filename: string): { raw: RawMessage[]; source: ChatSource } {
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (isZip) {
    let files: Record<string, Uint8Array>;
    try {
      files = unzipSync(bytes, { filter: (f) => /\.(txt|json)$/i.test(f.name) && !f.name.startsWith("__MACOSX") });
    } catch {
      throw new UnreadableExport("zip");
    }
    const names = Object.keys(files);
    const txt = names.find((n) => /(^|\/)_chat\.txt$/i.test(n)) ?? names.find((n) => /\.txt$/i.test(n));
    if (txt) return readText(strFromU8(files[txt]));
    const users = names.find((n) => /(^|\/)users\.json$/i.test(n));
    const days = names.filter((n) => /\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort();
    if (!days.length) throw new UnreadableExport("zip");
    // A workspace export has one folder per channel: take the busiest one.
    const byChannel = new Map<string, string[]>();
    for (const d of days) {
      const ch = d.split("/").slice(0, -1).join("/");
      byChannel.set(ch, [...(byChannel.get(ch) ?? []), d]);
    }
    const channel = [...byChannel.values()].sort((a, b) => b.length - a.length)[0];
    const messages = channel.flatMap((d) => JSON.parse(strFromU8(files[d])) as unknown[]);
    const userList = users ? (JSON.parse(strFromU8(files[users])) as []) : [];
    return { raw: parseSlack(messages as [], userList), source: "slack" };
  }
  const text = new TextDecoder().decode(bytes);
  // An iOS WhatsApp export also starts with "[", so a chat wins over JSON when it looks like one.
  if (!looksLikeWhatsApp(text) && (/\.json$/i.test(filename) || /^\s*[[{]/.test(text))) {
    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch {
      throw new UnreadableExport("json");
    }
    const list = Array.isArray(value) ? value : ((value as { messages?: unknown[] })?.messages ?? null);
    const users = Array.isArray(value) ? [] : ((value as { users?: [] })?.users ?? []);
    if (!looksLikeSlack(list)) throw new UnreadableExport("json");
    return { raw: parseSlack(list as [], users), source: "slack" };
  }
  return readText(text);
}

function readText(text: string): { raw: RawMessage[]; source: ChatSource } {
  const source = looksLikeWhatsApp(text);
  if (!source) throw new UnreadableExport("text");
  return { raw: parseWhatsApp(text), source };
}

export function normalise(raw: RawMessage[], source: ChatSource): Ingested {
  const timed = raw.filter((r) => !Number.isNaN(r.date.getTime())).sort((a, b) => a.date.getTime() - b.date.getTime());
  const human = timed.filter((r) => !r.system && r.author);
  if (human.length < 2) throw new UnreadableExport("empty");

  const { start, end } = yearWindow(human[0].date, human[human.length - 1].date, (from, to) => human.some((r) => r.date >= from && r.date < to));
  const inWindow = timed.filter((r) => r.date >= start && r.date < end);
  const authors = [...new Set(timed.flatMap((r) => (r.author ? [r.author] : [])))];
  const firstName = firstNamer(authors);
  const aliases = new Map(authors.map((author) => [author.trim().replace(/^~\s*/, ""), firstName(author)]));
  const fullNames = [...aliases.keys()]
    .filter((name) => name !== aliases.get(name) && /\p{L}\s+\p{L}/u.test(name))
    .sort((a, b) => b.length - a.length);
  const fullNamePattern = fullNames.length
    ? new RegExp(`(?<![\\p{L}\\p{M}])(?:${fullNames.map(escapeRegExp).join("|")})(?![\\p{L}\\p{M}])`, "gu")
    : null;

  const messages: Message[] = [];
  const system: SystemEvent[] = [];
  const byKey = new Map<string, string>();
  for (const r of inWindow) {
    const ts = r.date.toISOString();
    if (r.system || !r.author) {
      system.push({
        id: `s${system.length + 1}`,
        ts,
        kind: r.system?.kind ?? "other",
        subject: r.system?.subject ? firstName(r.system.subject) : undefined,
        text: r.text,
      });
      continue;
    }
    const id = `m${messages.length + 1}`;
    if (r.key) byKey.set(r.key, id);
    messages.push({
      id,
      ts,
      author: firstName(r.author),
      text: fullNamePattern ? r.text.replace(fullNamePattern, (name) => aliases.get(name) ?? name) : r.text,
      media: r.media,
      replyTo: r.replyTo,
      reactions: r.reactions,
      deleted: r.deleted,
      edited: r.edited,
      system: false,
    });
  }
  for (const m of messages) if (m.replyTo) m.replyTo = byKey.get(m.replyTo);

  const removed = [...new Set(system.filter((s) => s.kind === "removed" && s.subject).map((s) => s.subject as string))];
  const last = messages[messages.length - 1];
  return {
    chat: { source, messages, system },
    // The period is what the recap actually covers: first to last message in the window.
    period: periodFor(new Date(messages[0].ts), new Date(last.ts), human[0].date < start),
    removed,
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Maps full names to first names. Two people with the same first name get a last initial.
 * Phone numbers become "Someone 1", "Someone 2", so no number reaches a model.
 */
export function firstNamer(authors: string[]): (name: string) => string {
  const map = new Map<string, string>();
  const clean = (n: string) => n.replace(/^~\s*/, "").replace(/[‎‏‪-‮]/g, "").trim();
  const isPhone = (n: string) => /^\+?[\d\s()-]{6,}$/.test(n);
  const first = (n: string) => (clean(n).split(/\s+/).find((w) => /\p{L}/u.test(w)) ?? clean(n)).replace(/[^\p{L}\p{M}'-]/gu, "");
  const counts = new Map<string, number>();
  for (const a of authors) if (!isPhone(clean(a))) counts.set(first(a), (counts.get(first(a)) ?? 0) + 1);
  let phones = 0;
  for (const a of authors) {
    const c = clean(a);
    if (isPhone(c)) map.set(a, `Someone ${++phones}`);
    else if ((counts.get(first(a)) ?? 0) > 1) {
      const parts = c.split(/\s+/);
      map.set(a, parts.length > 1 ? `${first(a)} ${parts[parts.length - 1][0].toUpperCase()}.` : first(a));
    } else map.set(a, first(a) || "Someone");
  }
  return (name: string) => {
    if (map.has(name)) return map.get(name) as string;
    const c = clean(name);
    if (/^you$/i.test(c)) return "the sharer";
    for (const [full, short] of map) if (clean(full) === c || clean(full).split(/\s+/)[0] === c.split(/\s+/)[0]) return short;
    return isPhone(c) ? "Someone" : first(c) || "Someone";
  };
}

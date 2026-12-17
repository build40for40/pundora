import { parseString } from "whatsapp-chat-parser";
import type { MediaType, SystemKind } from "./types.ts";

/** One line from the export before names and ids are settled. */
export type RawMessage = {
  date: Date;
  author: string | null;
  text: string;
  media: { type: MediaType; name?: string }[];
  deleted: boolean;
  edited: boolean;
  system?: { kind: SystemKind; subject?: string };
  reactions?: { emoji: string; count: number }[];
  replyTo?: string;
  threadKey?: string;
  key?: string;
};

const LTR = /[‎‏‪-‮⁦-⁩﻿]/g;
const SPACES = /[   ]/g;

/** True if the text looks like a WhatsApp export (iOS or Android). */
export function looksLikeWhatsApp(text: string): "whatsapp_ios" | "whatsapp_android" | null {
  const head = text.replace(LTR, "").slice(0, 4000);
  if (/^\[\d{1,4}[./-]\d{1,2}[./-]\d{1,4},? \d{1,2}[:.]\d{2}/m.test(head)) return "whatsapp_ios";
  if (/^\d{1,4}[./-]\d{1,2}[./-]\d{1,4},? \d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:\s?[apAP]\.?[mM]\.?)? [-–] /m.test(head)) return "whatsapp_android";
  return null;
}

export function parseWhatsApp(input: string): RawMessage[] {
  // Narrow no-break spaces (iOS 17 times) and no-break spaces become plain spaces. Direction marks
  // stay for now: on iOS they are how system lines and media lines are told apart.
  const text = input.replace(/\r\n?/g, "\n").replace(SPACES, " ").replace(/^﻿/, "");
  const parsed = parseString(text, { parseAttachments: true });
  const out: RawMessage[] = [];
  for (const p of parsed) {
    const raw = p.message;
    const marked = /^[‎‏]/.test(raw);
    const body = raw.replace(LTR, "").trim();
    const author = p.author?.replace(LTR, "").replace(/^~\s*/, "").trim() || null;
    const media: RawMessage["media"] = [];
    let deleted = false;
    let edited = false;
    let clean = body;

    const sys = systemKind(body);
    if (author === null || (marked && sys)) {
      out.push({
        date: p.date,
        author: null,
        text: body,
        media,
        deleted,
        edited,
        system: sys ?? { kind: "other" },
      });
      continue;
    }

    if (/<This message was edited>\s*$/i.test(clean)) {
      edited = true;
      clean = clean.replace(/\s*<This message was edited>\s*$/i, "");
    }
    const adminDeleted = /^This message was deleted by admin\b/i.test(clean);
    if (adminDeleted || /^(This message was deleted\.?|You deleted this message\.?)$/i.test(clean)) {
      deleted = true;
      clean = "";
    }

    const omitted = clean.match(/^(image|video|audio|sticker|GIF|document|Contact card|voice message) omitted$/i);
    if (omitted) {
      media.push({ type: mediaFromWord(omitted[1]) });
      clean = "";
    } else if (/^<Media omitted>$/i.test(clean)) {
      media.push({ type: "image" });
      clean = "";
    } else if (p.attachment) {
      media.push({ type: mediaFromFile(p.attachment.fileName), name: p.attachment.fileName });
      clean = clean
        .replace(/<attached: [^>]+>/i, "")
        .replace(/\S+\.\w{2,5} \(file attached\)/i, "")
        .trim();
    } else if (/^\S+ \(\d+ pages?\) [•·] .*omitted$/i.test(clean) || /document omitted$/i.test(clean)) {
      media.push({ type: "document" });
      clean = "";
    }
    if (/^POLL:/i.test(clean)) clean = clean.replace(/\n?OPTION:/gi, "\n- ");

    for (const url of clean.match(/https?:\/\/\S+/gi) ?? []) media.push({ type: "link", name: url });

    out.push({ date: p.date, author, text: clean, media, deleted, edited });
    if (adminDeleted) {
      out.push({ date: p.date, author: null, text: body, media: [], deleted: false, edited: false, system: { kind: "admin_deleted" } });
    }
  }
  return out;
}

function mediaFromWord(word: string): MediaType {
  const w = word.toLowerCase();
  if (w === "image") return "image";
  if (w === "video") return "video";
  if (w === "gif") return "gif";
  if (w === "sticker") return "sticker";
  if (w === "audio" || w === "voice message") return "audio";
  return "document";
}

function mediaFromFile(name: string): MediaType {
  const n = name.toLowerCase();
  if (/gif/.test(n) && /\.(mp4|gif)$/.test(n)) return "gif";
  if (/\.(jpe?g|png|heic|webp)$/.test(n)) return n.includes("sticker") || n.endsWith(".webp") ? "sticker" : "image";
  if (/\.(mp4|mov|3gp)$/.test(n)) return "video";
  if (/\.(opus|m4a|mp3|aac|ogg)$/.test(n)) return "audio";
  return "document";
}

/** Classifies a WhatsApp system line. Returns null for ordinary text. */
export function systemKind(text: string): { kind: SystemKind; subject?: string } | null {
  let m: RegExpMatchArray | null;
  if ((m = text.match(/^(.+?) removed (.+)$/))) return { kind: "removed", subject: m[2] };
  if ((m = text.match(/^(.+?) was removed\b/))) return { kind: "removed", subject: m[1] };
  if ((m = text.match(/^(.+?) added (.+)$/))) return { kind: "join", subject: m[2] };
  if ((m = text.match(/^(.+?) joined using this group's invite link$/i))) return { kind: "join", subject: m[1] };
  if ((m = text.match(/^(.+?) joined( from the community)?$/i))) return { kind: "join", subject: m[1] };
  if ((m = text.match(/^(.+?) left$/))) return { kind: "leave", subject: m[1] };
  if (/pinned a message/i.test(text)) return { kind: "pin" };
  if ((m = text.match(/^(.+?) (?:is|are) now an admin$/i)) || /now an admin|no longer an admin|changed (?:this group's|the group) settings|changed the group description|changed (?:the subject|this group's icon|the group name)|created group|created this group/i.test(text)) {
    return { kind: "admin", subject: m?.[1] };
  }
  if (/deleted by admin/i.test(text)) return { kind: "admin_deleted" };
  if (/end-to-end encrypted|security code (?:changed|with)|disappearing messages|changed their phone number/i.test(text)) return { kind: "other" };
  return null;
}

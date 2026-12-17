/** Ingest: a WhatsApp export (.txt text) to clean messages. Android and iOS shapes. */

export interface ChatMessage {
  id: string;
  speaker: string;
  text: string;
  date: string;
  hour: number;
  media: boolean;
}

export interface ParsedChat {
  /** A document has no speakers: its "messages" are paragraphs, with the section title in `date`. */
  kind: "chat" | "document";
  messages: ChatMessage[];
  participants: string[];
  chatName?: string;
  /** Documents only: one entry per section, for the stats. */
  sections?: { title: string; words: number }[];
}

export class ImportError extends Error {
  constructor(
    readonly code: "too_short" | "too_long" | "empty",
    message: string
  ) {
    super(message);
  }
}

export const MIN_MESSAGES = 8;
export const MAX_MESSAGES = 20000;

// 12/11/2026, 09:01 - Name: text      [12/11/2026, 09:01:22] Name: text
// 12/11/26, 9:01 pm - Name: text
const LINE =
  /^‎?\[?(\d{1,4}[/.\-]\d{1,2}[/.\-]\d{1,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap]\.?m\.?)?\]?\s*(?:-\s)?(.*)$/i;

const MEDIA = /^(<media omitted>|<attached: .*>|(image|video|audio|sticker|gif|document|contact card) omitted)$/i;

export function parseWhatsApp(raw: string): ParsedChat {
  const text = raw.replace(/\r\n?/g, "\n").replace(/[  ]/g, " ").replace(/^﻿/, "");
  if (!text.trim()) throw new ImportError("empty", "Empty file.");

  const messages: ChatMessage[] = [];
  let chatName: string | undefined;
  let matched = 0;
  let last: ChatMessage | null = null;

  for (const line of text.split("\n")) {
    const m = LINE.exec(line);
    if (!m) {
      if (last) last.text += `\n${line}`;
      continue;
    }
    matched++;
    const [, date, hh, mm, ampm, rest] = m;
    let hour = Number(hh);
    if (ampm) {
      const pm = ampm.toLowerCase().startsWith("p");
      hour = (hour % 12) + (pm ? 12 : 0);
    }
    void mm;
    const colon = rest!.indexOf(": ");
    if (colon === -1) {
      // A system line. Mine the group name from "created group".
      const g = /created group "(.+)"/.exec(rest!);
      if (g && !chatName) chatName = g[1];
      last = null;
      continue;
    }
    const speaker = rest!.slice(0, colon).replace(/^~\s*/, "").trim();
    const body = rest!.slice(colon + 2).replace(/‎/g, "").trim();
    last = {
      id: `m${messages.length + 1}`,
      speaker,
      text: body,
      date: date!,
      hour,
      media: MEDIA.test(body),
    };
    messages.push(last);
  }

  if (matched < 3) throw new ImportError("too_short", "Not a chat.");
  for (const m of messages) m.text = m.text.trim();
  if (messages.length < MIN_MESSAGES) throw new ImportError("too_short", "Not enough chat.");
  if (messages.length > MAX_MESSAGES) throw new ImportError("too_long", "Too much chat.");

  return {
    kind: "chat",
    messages,
    participants: [...new Set(messages.map((x) => x.speaker))],
    chatName,
  };
}

export const MIN_WORDS = 30;
export const MAX_CHARS = 400_000;
const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** A document: Markdown or plain text, no speakers. Split by headings, else by paragraphs. */
export function parseDocument(raw: string): ParsedChat {
  const text = raw.replace(/\r\n?/g, "\n").replace(/^\ufeff/, "");
  if (!text.trim()) throw new ImportError("empty", "Empty file.");
  if (text.length > MAX_CHARS) throw new ImportError("too_long", "Too much text.");
  if (wordCount(text) < MIN_WORDS) throw new ImportError("too_short", "Not enough to work with.");

  const messages: ChatMessage[] = [];
  const sections: { title: string; words: number }[] = [];
  const hasHeadings = /^#{1,6}\s+\S/m.test(text);
  const blocks: { title: string; body: string }[] = [];
  if (hasHeadings) {
    let title = "";
    let buf: string[] = [];
    const flush = () => {
      if (buf.join("").trim()) blocks.push({ title, body: buf.join("\n") });
      buf = [];
    };
    for (const line of text.split("\n")) {
      const h = /^#{1,6}\s+(.*\S)\s*$/.exec(line);
      if (h) {
        flush();
        title = h[1]!;
      } else buf.push(line);
    }
    flush();
  } else {
    for (const p of text.split(/\n\s*\n/)) if (p.trim()) blocks.push({ title: "", body: p });
  }
  for (const b of blocks) {
    sections.push({ title: b.title, words: wordCount(b.body) });
    // Paragraphs inside a section, with the Markdown furniture trimmed off.
    for (const para of b.body.split(/\n\s*\n/)) {
      const clean = para
        .split("\n")
        .map((l) => l.replace(/^\s*(?:(?:[-*+>]|\d+[.)])\s+)?(?:\[[ xX]\]\s+)?/, "").trim())
        .filter(Boolean)
        .join(" ")
        .replace(/[*_`]+/g, "");
      if (clean) {
        messages.push({ id: `m${messages.length + 1}`, speaker: "", text: clean, date: b.title, hour: 0, media: false });
      }
    }
  }
  if (messages.length === 0) throw new ImportError("empty", "Empty file.");
  return { kind: "document", messages, participants: [], sections };
}

/** Any text: a WhatsApp export if it looks like one, otherwise a document. */
export function parseAny(raw: string): ParsedChat {
  try {
    return parseWhatsApp(raw);
  } catch (e) {
    if (e instanceof ImportError && e.message === "Not a chat.") return parseDocument(raw);
    throw e;
  }
}

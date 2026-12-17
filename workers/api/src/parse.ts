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
  messages: ChatMessage[];
  participants: string[];
  chatName?: string;
}

export class ImportError extends Error {
  constructor(
    readonly code: "not_whatsapp" | "too_short" | "too_long" | "empty",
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

  if (matched < 3) throw new ImportError("not_whatsapp", "Not a WhatsApp export.");
  for (const m of messages) m.text = m.text.trim();
  if (messages.length < MIN_MESSAGES) throw new ImportError("too_short", "Not enough chat.");
  if (messages.length > MAX_MESSAGES) throw new ImportError("too_long", "Too much chat.");

  return {
    messages,
    participants: [...new Set(messages.map((x) => x.speaker))],
    chatName,
  };
}

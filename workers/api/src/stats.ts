import type { ChatMessage, ParsedChat } from "./parse.js";

/** Stats: plain counts, no model. Every number on a card comes from here. */
export interface PersonStats {
  name: string;
  posts: number;
  night: number;
  media: number;
  links: number;
  laughsReceived: number;
  repliesReceived: number;
}

export interface Stats {
  kind: "chat" | "document";
  /** Messages for a chat, words for a document. */
  total: number;
  /** Documents only. */
  topics: number;
  longestSection: number;
  people: number;
  media: number;
  busiestHour: number;
  perPerson: PersonStats[];
}

const LAUGH = /\b(ha(ha)+|lol|lmao|rofl)\b|😂|🤣|\bhaha\b/i;

export function computeStats(chat: ParsedChat): Stats {
  if (chat.kind === "document") {
    const secs = chat.sections ?? [];
    return {
      kind: "document",
      total: secs.reduce((n, x) => n + x.words, 0),
      topics: secs.length,
      longestSection: Math.max(0, ...secs.map((x) => x.words)),
      people: 0,
      media: 0,
      busiestHour: 0,
      perPerson: [],
    };
  }
  const per = new Map<string, PersonStats>();
  for (const name of chat.participants) {
    per.set(name, { name, posts: 0, night: 0, media: 0, links: 0, laughsReceived: 0, repliesReceived: 0 });
  }
  const hours = new Array<number>(24).fill(0);
  let media = 0;
  chat.messages.forEach((m: ChatMessage, i) => {
    const p = per.get(m.speaker)!;
    p.posts++;
    hours[m.hour]!++;
    if (m.hour >= 0 && m.hour < 5) p.night++;
    if (m.media) {
      media++;
      p.media++;
    }
    if (/https?:\/\//.test(m.text)) p.links++;
    const prev = chat.messages[i - 1];
    if (prev && prev.speaker !== m.speaker) {
      const target = per.get(prev.speaker)!;
      target.repliesReceived++;
      if (LAUGH.test(m.text)) target.laughsReceived++;
    }
  });
  const busiestHour = hours.indexOf(Math.max(...hours));
  return {
    kind: "chat",
    topics: 0,
    longestSection: 0,
    total: chat.messages.length,
    people: chat.participants.length,
    media,
    busiestHour,
    perPerson: [...per.values()],
  };
}

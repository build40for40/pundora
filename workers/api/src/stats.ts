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
  total: number;
  people: number;
  media: number;
  busiestHour: number;
  perPerson: PersonStats[];
}

const LAUGH = /\b(ha(ha)+|lol|lmao|rofl)\b|😂|🤣|\bhaha\b/i;

export function computeStats(chat: ParsedChat): Stats {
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
    total: chat.messages.length,
    people: chat.participants.length,
    media,
    busiestHour,
    perPerson: [...per.values()],
  };
}

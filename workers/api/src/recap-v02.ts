import { ModelUpstreamError } from "./claude.js";
import type { ChatMessage } from "./parse.js";
import { buildRecapSystemPrompt, buildRecapUserPrompt, formatConversation, ARCHETYPES } from "./prompt-v02.js";
import type { Stats } from "./stats.js";
import type { Dials } from "./types.js";

/**
 * Prompt v0.2 (draft): one call for the whole chat. This module only calls the
 * model and checks what comes back. It is not wired into cards.ts yet, so the
 * story engine Nic is pushing can land first and pick it up.
 */

export interface RecapPun {
  messageId: string;
  punchline: string;
  kicker: string;
  setup: string;
  reveal: { a: { label: string; words: string[] }; b: { label: string; words: string[] }; pivot: string };
  altText: string;
  sectionId: number;
}

export interface RecapResult {
  sections: { id: number; status: "open" | "careful" | "closed" }[];
  puns: RecapPun[];
  cover: { title: string; subtitle: string } | null;
  persona: { archetype: string; person: string; story: string; toast: string; evidence: string[] } | null;
  licence: Dials | null;
}

const str = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

function extractJson(raw: string): unknown {
  let t = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  if (!t.startsWith("{")) {
    const a = t.indexOf("{");
    const b = t.lastIndexOf("}");
    if (a !== -1 && b > a) t = t.slice(a, b + 1);
  }
  try {
    return JSON.parse(t);
  } catch {
    throw new ModelUpstreamError("Model returned invalid JSON");
  }
}

/**
 * Check a v0.2 reply against what we actually sent. Anything that does not
 * hold up is dropped, never repaired: a pun whose message id is not in the chat,
 * one in a closed section, one over the word limits, a persona who is not a
 * speaker or whose archetype is not on the list.
 */
export function parseRecapJson(raw: string, messages: ChatMessage[], stats: Stats): RecapResult {
  const root = extractJson(raw);
  if (!root || typeof root !== "object" || Array.isArray(root)) {
    throw new ModelUpstreamError("Model returned a non-object JSON payload");
  }
  const r = root as Record<string, any>;
  const ids = new Set(messages.map((m) => m.id));
  const speakers = new Set(stats.perPerson.map((p) => p.name));

  const sections = (Array.isArray(r.sections) ? r.sections : [])
    .map((s: any) => ({ id: Number(s?.id), status: s?.status }))
    .filter((s: any) => Number.isFinite(s.id) && ["open", "careful", "closed"].includes(s.status));
  const closed = new Set<number>(sections.filter((s: any) => s.status === "closed").map((s: any) => s.id));

  const puns: RecapPun[] = [];
  for (const p of Array.isArray(r.puns) ? r.puns : []) {
    const c = p?.card;
    const punchline = str(c?.punchline, 200);
    const messageId = str(p?.message_id, 40);
    const sectionId = Number(p?.section_id);
    const pivot = str(c?.reveal?.pivot, 40);
    if (!punchline || words(punchline) > 12) continue;
    if (!ids.has(messageId)) continue;
    if (closed.has(sectionId)) continue;
    if (!pivot || !str(c?.reveal?.a?.label, 40) || !str(c?.reveal?.b?.label, 40)) continue;
    const kicker = str(c?.kicker, 60);
    const setup = str(c?.setup, 160);
    if (words(kicker) > 5 || words(setup) > 16) continue;
    const list = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 6).map((x) => x.slice(0, 30)) : []);
    puns.push({
      messageId,
      punchline,
      kicker,
      setup,
      reveal: {
        a: { label: str(c.reveal.a.label, 40), words: list(c.reveal.a.words) },
        b: { label: str(c.reveal.b.label, 40), words: list(c.reveal.b.words) },
        pivot,
      },
      altText: str(c?.alt_text, 240),
      sectionId,
    });
    if (puns.length === 5) break;
  }

  const cv = r.cover;
  const cover =
    cv && str(cv.title, 80) && words(str(cv.title, 80)) <= 6
      ? { title: str(cv.title, 80), subtitle: str(cv.subtitle, 100) }
      : null;

  const ps = r.persona;
  const persona =
    ps &&
    (ARCHETYPES as readonly string[]).includes(ps.archetype) &&
    speakers.has(str(ps.person, 80)) &&
    str(ps.story, 240) &&
    str(ps.toast, 120)
      ? {
          archetype: ps.archetype as string,
          person: str(ps.person, 80),
          story: str(ps.story, 240),
          toast: str(ps.toast, 120),
          evidence: (Array.isArray(ps.evidence) ? ps.evidence : []).filter((e: unknown) => typeof e === "string" && ids.has(e)).slice(0, 5),
        }
      : null;

  const l = r.room_card?.licence;
  const dial = (v: unknown) => (typeof v === "number" ? Math.max(0, Math.min(4, Math.round(v))) : 0);
  const licence = l ? { appetite: dial(l.appetite), cheek: dial(l.cheek), innuendo: dial(l.innuendo), groan: dial(l.groan), reach: dial(l.reach) } : null;

  return { sections, puns, cover, persona, licence };
}

export function statsForPrompt(stats: Stats): string {
  const lines = [
    `total messages: ${stats.total}`,
    `people: ${stats.people}`,
    `pictures, GIFs and clips: ${stats.media}`,
    `busiest hour: ${String(stats.busiestHour).padStart(2, "0")}:00`,
  ];
  for (const p of stats.perPerson) {
    lines.push(
      `${p.name}: ${p.posts} posts, ${p.night} after midnight, ${p.media} media, ${p.links} links, ${p.laughsReceived} laughs received, ${p.repliesReceived} replies received`
    );
  }
  return lines.join("\n");
}

export async function generateRecapWithClaude(options: {
  apiKey: string;
  model: string;
  messages: ChatMessage[];
  stats: Stats;
  dials: Dials;
  chatName: string;
  fetchImpl?: typeof fetch;
}): Promise<RecapResult> {
  const fetchFn = options.fetchImpl ?? fetch;
  const response = await fetchFn("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${options.apiKey}` },
    body: JSON.stringify({
      model: options.model,
      max_completion_tokens: 6000,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: buildRecapSystemPrompt() },
        {
          role: "user",
          content: buildRecapUserPrompt({
            conversation: formatConversation(options.messages),
            stats: statsForPrompt(options.stats),
            dials: options.dials,
            chatName: options.chatName,
          }),
        },
      ],
    }),
  });
  if (!response.ok) throw new ModelUpstreamError(`OpenAI API returned ${response.status}`, 502);
  const data = (await response.json()) as { choices?: { message?: { content?: string | null } }[] };
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new ModelUpstreamError("OpenAI response contained no message content");
  return parseRecapJson(text, options.messages, options.stats);
}

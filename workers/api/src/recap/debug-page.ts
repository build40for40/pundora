import type { JobState } from "./job.ts";
import type { TraceEvent } from "./trace.ts";
import { recapToGenerated } from "./to-cards.ts";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Parses a model answer that is JSON text, or returns it as it is. */
function parsed(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}
const pretty = (value: unknown) => {
  const v = parsed(value);
  return typeof v === "string" ? v : JSON.stringify(v, null, 2);
};
const block = (title: string, value: unknown) =>
  value === undefined ? "" : `<details><summary>${esc(title)}</summary><pre>${esc(pretty(value))}</pre></details>`;
const secs = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

// The pipeline's order, and what each stage is called on the progress bar.
const STAGES: { stage: string; title: string; note: string }[] = [
  { stage: "room_profile", title: "1. Reading the room", note: "Who they are, how formal, how far a joke can go, and the archetypes." },
  { stage: "story_miner", title: "2. Finding stories", note: "Reads the candidate moments in the chat and keeps the ones worth telling." },
  { stage: "pun", title: "3. Writing puns", note: "One pun per story, written on its own." },
  { stage: "pun_judge", title: "4. Judging puns", note: "Scores every pun 1 to 5. Only 4 and 5 go forward." },
  { stage: "composer", title: "5. Composing", note: "Turns the stories and puns into cards, toasts and a poem." },
  { stage: "safety", title: "6. Safety check", note: "Cuts anything that should not be said. It cuts, it never softens." },
];

function punOf(e: TraceEvent): { pun?: string; why?: string } {
  const out = parsed(e.output) as { pun?: string; why?: string } | null;
  return out && typeof out === "object" ? { pun: out.pun, why: out.why } : {};
}

function eventHtml(e: TraceEvent): string {
  const tags = [`<span class="ms">${secs(e.ms)}</span>`, e.effort ? `<span class="tag">${esc(e.effort)} effort</span>` : "", e.retry ? `<span class="tag warn">retry</span>` : "", e.error ? `<span class="tag bad">error</span>` : ""].join(" ");
  const err = e.error ? `<p class="err">${esc(e.error)}</p>` : "";
  return `<div class="call"><p class="callhead">#${e.n} ${esc(e.kind)} ${tags}</p>${err}${block("Instructions (system prompt)", e.system)}${block("Asked", e.input)}${block("Answered", e.output)}</div>`;
}

function punTable(events: TraceEvent[]): string {
  const rows = events
    .map((e) => {
      const input = e.input as { text?: string; story?: string };
      const { pun, why } = punOf(e);
      return `<tr><td>${esc(input?.text ?? input?.story ?? "")}</td><td><b>${esc(pun ?? "(none)")}</b></td><td>${esc(why ?? "")}</td></tr>`;
    })
    .join("");
  return rows ? `<table><tr><th>Story</th><th>Pun</th><th>Why it works</th></tr>${rows}</table>` : "";
}

function judgeTable(events: TraceEvent[]): string {
  const e = events.find((x) => !x.retry && x.output !== undefined) ?? events[0];
  if (!e) return "";
  const asked = (e.input as { puns?: { id: string; story: string; pun: string }[] })?.puns ?? [];
  const scores = (parsed(e.output) as { scores?: { id: string; score: number }[] } | null)?.scores ?? [];
  const byId = new Map(scores.map((s) => [s.id, s.score]));
  const rows = asked
    .map((p) => {
      const score = byId.get(p.id);
      const kept = (score ?? 0) >= 4;
      return `<tr class="${kept ? "kept" : "cut"}"><td>${esc(score ?? "?")}</td><td>${kept ? "kept" : "dropped"}</td><td><b>${esc(p.pun)}</b></td><td>${esc(p.story)}</td></tr>`;
    })
    .join("");
  return rows ? `<table><tr><th>Score</th><th></th><th>Pun</th><th>Story</th></tr>${rows}</table>` : "";
}

function diagnosticsHtml(state: JobState): string {
  const d = state.recap?.diagnostics;
  if (!d) return "";
  const list = (items: string[]) => (items.length ? `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : "<p>None.</p>");
  return `<section><h2>What the code did (no model)</h2>
<p class="note">Counting, finding candidate moments and checking numbers are plain code.</p>
${block("Stats", d.stats)}
${block("Dials the engine used", d.licence)}
<h3>${d.candidates.length} candidate moments found</h3>${list(d.candidates.map((c) => `${c.signal}: ${c.summary}`))}
<h3>${d.kept.length} stories kept</h3>${list(d.kept.map((k) => `[${k.beat}] ${k.story}${k.pun ? `  → PUN: ${k.pun}` : "  (no pun kept)"}`))}
<h3>${d.dropped.length} dropped</h3>${list(d.dropped.map((x) => `${x.candidate}: ${x.reason}`))}
<h3>${d.cuts.length} cuts by the safety check</h3>${list(d.cuts.map((c) => JSON.stringify(c)))}</section>`;
}

function cardsHtml(state: JobState): string {
  if (!state.recap) return "";
  const g = recapToGenerated(state.recap, "debug");
  const rows = g.cards
    .map((c, i) => `<tr><td>${i + 1}</td><td>${esc(c.kind)}</td><td>${esc(c.image ?? "")}</td><td>${esc(c.punchline ?? c.persona?.story ?? (c.number ? `${c.number} ${c.label ?? ""}` : c.title ?? ""))}</td></tr>`)
    .join("");
  const poem = state.recap.poem;
  return `<section><h2>The cards the app gets (${g.cards.length})</h2><table><tr><th>#</th><th>Kind</th><th>Picture</th><th>Line</th></tr>${rows}</table>
<p class="note">Left out of the app: the engine wrote ${state.recap.cards.length} cards, ${state.recap.toasts.length} toasts and a ${poem?.verses.length ?? 0} verse poem.</p>
${block("The engine's own recap, before the app picks cards", state.recap)}</section>`;
}

export function debugPage(id: string, state: JobState, events: TraceEvent[]): string {
  const working = state.status === "working";
  const total = events.reduce((n, e) => n + e.ms, 0);
  const sections = STAGES.map(({ stage, title, note }) => {
    const mine = events.filter((e) => e.stage === stage);
    const ms = mine.reduce((n, e) => n + e.ms, 0);
    const head = `<h2>${esc(title)} <span class="ms">${mine.length ? `${mine.length} call${mine.length > 1 ? "s" : ""}, ${secs(ms)}` : working ? "waiting" : "not run"}</span></h2><p class="note">${esc(note)}</p>`;
    const summary = stage === "pun" ? punTable(mine.filter((e) => !e.error)) : stage === "pun_judge" ? judgeTable(mine) : "";
    return `<section>${head}${summary}${mine.map(eventHtml).join("")}</section>`;
  }).join("");
  const status = state.status === "failed" ? `failed: ${esc(state.error)}` : working ? `working, on ${esc(state.stage ?? "starting")}` : "done";
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">${working ? '<meta http-equiv="refresh" content="3">' : ""}<title>Engine debugger</title><style>
body{font:15px/1.45 system-ui,sans-serif;margin:0;padding:24px;max-width:1000px;color:#2a0a16;background:#fff}
h1{margin:0 0 4px}h2{margin:28px 0 4px;border-top:2px solid #5c0f2c;padding-top:14px}h3{margin:16px 0 4px;font-size:15px}
.note{color:#7f4a5c;margin:0 0 8px}.ms{font-weight:400;font-size:13px;background:#ffe14d;padding:1px 8px;border-radius:99px;margin-left:6px}
.tag{font-size:12px;background:#e9ecef;padding:1px 7px;border-radius:99px}.warn{background:#ffe14d}.bad{background:#c3aeff}
.call{border-left:4px solid #e9ecef;padding:4px 0 4px 12px;margin:10px 0}.callhead{margin:0;font-weight:600}.err{color:#a00;margin:4px 0}
details{margin:4px 0}summary{cursor:pointer;color:#00804d;font-weight:600}pre{background:#f6f6f6;padding:10px;overflow:auto;max-height:420px;font-size:12px;white-space:pre-wrap;word-break:break-word}
table{border-collapse:collapse;width:100%;margin:8px 0}th,td{border:1px solid #e9ecef;padding:6px 8px;text-align:left;vertical-align:top}th{background:#f6f6f6}
tr.kept td:first-child{background:#00804d;color:#fff;font-weight:700}tr.cut{color:#888}tr.cut td:first-child{background:#e9ecef}
</style></head><body><h1>Engine debugger</h1><p class="note">Job ${esc(id)} · ${status} · ${events.length} model calls · ${secs(total)} of model time${working ? " · refreshing every 3 seconds" : ""}</p>
<p class="note">This keeps the chat text it was given. It only exists while RECAP_DEBUG is on, which production never is.</p>
${sections}${diagnosticsHtml(state)}${cardsHtml(state)}</body></html>`;
}

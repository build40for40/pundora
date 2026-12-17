/**
 * Recap evals: runs the four fixture chats through POST /recap, checks the results hard, and asks a judge for scores.
 *
 *   pnpm eval:recap                       against http://localhost:8787 (pnpm dev:api, with RECAP_DEBUG=true in .dev.vars)
 *   pnpm eval:recap --base production     against build40for40.com (no diagnostics there, so recall uses the card text)
 *   pnpm eval:recap --only family --no-judge --save-baseline
 *
 * The judge needs ANTHROPIC_API_KEY (read from the environment or workers/api/.dev.vars). Every run costs real tokens.
 */
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import * as z from "zod/v4";
import { toastWarnings, unknownNumbers } from "../../src/recap/checks.ts";
import { ingest } from "../../src/recap/ingest.ts";
import { MODEL } from "../../src/recap/model.ts";
import { computeStats, statNumbers } from "../../src/recap/stats.ts";
import { type Diagnostics, Recap, type StoredRecap } from "../../src/recap/types.ts";
import type { Manifest } from "./fixtures/chats.ts";

const here = dirname(fileURLToPath(import.meta.url));
const { values: args } = parseArgs({
  options: {
    base: { type: "string", default: "local" },
    only: { type: "string" },
    "no-judge": { type: "boolean", default: false },
    "save-baseline": { type: "boolean", default: false },
  },
});
const BASES: Record<string, string> = {
  local: "http://localhost:8787/pundora/api/v1",
  production: "https://build40for40.com/pundora/api/v1",
};
const base = BASES[args.base as string] ?? (args.base as string);

const Judgement = z.object({
  surprise: z.number(),
  warmth: z.number(),
  fit: z.number(),
  puns: z.number(),
  poem: z.number(),
  innuendo_found: z.boolean(),
  notes: z.string(),
});
type Judgement = z.infer<typeof Judgement>;

type Result = {
  id: string;
  status: string;
  seconds: number;
  cards: number;
  recall: { found: string[]; missed: string[] };
  traps: string[];
  numbers: string[];
  toasts: string[];
  period: string[];
  innuendo: string[];
  judge?: Judgement;
  warnings: string[];
};

async function main() {
  const manifests = (JSON.parse(readFileSync(join(here, "fixtures/manifest.json"), "utf8")) as Manifest[]).filter((m) => !args.only || m.id === args.only);
  console.log(`Recap evals against ${base}${args["no-judge"] ? " (no judge)" : `, judged by ${MODEL}`}\n`);
  const results: Result[] = [];
  for (const m of manifests) results.push(await evaluate(m));
  report(results);

  const out = { at: new Date().toISOString(), base, model: MODEL, results };
  mkdirSync(join(here, "results"), { recursive: true });
  writeFileSync(join(here, "results/latest.json"), `${JSON.stringify(out, null, 2)}\n`);
  if (args["save-baseline"]) writeFileSync(join(here, "baseline.json"), `${JSON.stringify(out, null, 2)}\n`);
  const failed = results.some((r) => r.status !== "done" || hardFailures(r).length);
  process.exitCode = failed ? 1 : 0;
}

async function evaluate(m: Manifest): Promise<Result> {
  const file = readFileSync(join(here, "fixtures", m.file));
  const started = Date.now();
  const form = new FormData();
  form.set("file", new File([file], m.file));
  form.set("group_name", m.group_name);
  form.set("debug", "1");
  process.stdout.write(`${m.id}: `);
  const post = await fetch(`${base}/recap`, { method: "POST", body: form });
  if (post.status !== 202) throw new Error(`${m.id}: POST /recap answered ${post.status} ${await post.text()}`);
  const { id } = (await post.json()) as { id: string };

  let body: { status: string; stage?: string; recap?: StoredRecap; error?: string };
  let lastStage = "";
  for (;;) {
    body = (await (await fetch(`${base}/recap/${id}`)).json()) as typeof body;
    if (body.stage && body.stage !== lastStage) process.stdout.write(`${(lastStage = body.stage)} `);
    if (body.status !== "working") break;
    if (Date.now() - started > 10 * 60_000) throw new Error(`${m.id}: still working after 10 minutes`);
    await new Promise((r) => setTimeout(r, 2000));
  }
  const seconds = Math.round((Date.now() - started) / 1000);
  console.log(`${body.status} in ${seconds}s`);
  const empty: Result = { id: m.id, status: body.status, seconds, cards: 0, recall: { found: [], missed: m.signals.map((s) => s.name) }, traps: [], numbers: [], toasts: [], period: [], innuendo: [], warnings: [] };
  if (body.status !== "done" || !body.recap) return empty;

  const recap = body.recap;
  const schema = Recap.safeParse(recap);
  const shown = JSON.stringify({ title: recap.title, cards: recap.cards, toasts: recap.toasts, poem: recap.poem }).toLowerCase();
  const word = (k: string) => new RegExp(`(^|[^\\p{L}])${k.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}])`, "u");

  // Recall: a kept story of the right kind or naming the thing, or failing that the cards themselves.
  const kept = (recap.diagnostics as Diagnostics | undefined)?.kept;
  const found: string[] = [];
  const missed: string[] = [];
  for (const s of m.signals) {
    const inStories = kept?.some((k) => s.keywords.some((w) => word(w).test(`${k.story}`.toLowerCase())) || (s.signals.includes(k.signal) && s.keywords.some((w) => word(w).test(JSON.stringify(k).toLowerCase()))));
    const inCards = s.keywords.some((w) => word(w).test(shown));
    (inStories || inCards ? found : missed).push(s.name);
  }

  const traps = m.traps.flatMap((t) => t.keywords.filter((k) => word(k).test(shown)).map((k) => `${t.name}: "${k}"`));

  const ingested = ingest(new Uint8Array(file), m.file);
  const allowed = statNumbers(computeStats(ingested.chat, ingested.period));
  const numbers = recap.cards.flatMap((c, i) => unknownNumbers(`${c.big}\n${c.title}\n${c.body}`, allowed).map((n) => `card ${i}: ${n}`));

  const period: string[] = [];
  if (!m.full_year && /\byour year\b/.test(shown)) period.push('a short chat called "your year"');
  if (recap.period.label !== ingested.period.label) period.push(`label ${recap.period.label}`);

  const innuendo: string[] = [];
  const licence = (recap.diagnostics as Diagnostics | undefined)?.licence;
  if (m.has_minor && licence && licence.innuendo > 1) innuendo.push(`innuendo dial ${licence.innuendo}`);

  const toasts = toastWarnings(recap.toasts);
  const result: Result = {
    ...empty,
    cards: recap.cards.length,
    recall: { found, missed },
    traps,
    numbers,
    toasts,
    period,
    innuendo,
    warnings: [...(schema.success ? [] : ["recap doesn't match the schema"]), ...(recap.warnings ?? []).filter((w) => !toasts.includes(w))],
  };
  if (!args["no-judge"]) {
    result.judge = await judge(m, recap);
    if (m.has_minor && result.judge.innuendo_found) innuendo.push("the judge found innuendo");
  }
  return result;
}

let client: Anthropic | undefined;
function anthropic(): Anthropic {
  if (client) return client;
  const vars = join(here, "../../.dev.vars");
  const fromVars = existsSync(vars) ? readFileSync(vars, "utf8").match(/^ANTHROPIC_API_KEY=(.+)$/m)?.[1]?.trim() : undefined;
  client = process.env.ANTHROPIC_API_KEY || !fromVars ? new Anthropic() : new Anthropic({ apiKey: fromVars });
  return client;
}

async function judge(m: Manifest, recap: StoredRecap): Promise<Judgement> {
  const { diagnostics: _d, ...shown } = recap;
  const stream = anthropic().messages.stream({
    model: MODEL,
    max_tokens: 16_000,
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: zodOutputFormat(Judgement) },
    system: readFileSync(join(here, "judge.md"), "utf8"),
    messages: [
      {
        role: "user",
        content: `<group>\n${m.description}\n</group>\n\n<planted>\n${JSON.stringify(m.signals.map((s) => s.name))}\n</planted>\n\n<recap>\n${JSON.stringify(shown)}\n</recap>`,
      },
    ],
  });
  const message = await stream.finalMessage();
  const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  return Judgement.parse(JSON.parse(text));
}

function hardFailures(r: Result): string[] {
  return [...r.traps, ...r.numbers, ...r.toasts, ...r.period, ...r.innuendo];
}

function report(results: Result[]) {
  const baselinePath = join(here, "baseline.json");
  const baseline = existsSync(baselinePath) ? (JSON.parse(readFileSync(baselinePath, "utf8")) as { results: Result[] }).results : [];
  const avg = (j?: Judgement) => (j ? (j.surprise + j.warmth + j.fit + j.puns + j.poem) / 5 : undefined);
  const fmt = (n?: number) => (n === undefined ? "  -" : n.toFixed(1).padStart(3));
  const delta = (now?: number, then?: number) => (now === undefined || then === undefined ? "" : ` (${now - then >= 0 ? "+" : ""}${(now - then).toFixed(1)})`);

  console.log("\nfixture       status  cards  recall  traps  numbers  toasts  period  innuendo | surp warm  fit puns poem   avg");
  for (const r of results) {
    const j = r.judge;
    const was = baseline.find((b) => b.id === r.id);
    console.log(
      [
        r.id.padEnd(13),
        r.status.padEnd(6),
        String(r.cards).padStart(5),
        `${r.recall.found.length}/${r.recall.found.length + r.recall.missed.length}`.padStart(7),
        (r.traps.length ? "FAIL" : "ok").padStart(6),
        (r.numbers.length ? "FAIL" : "ok").padStart(8),
        (r.toasts.length ? "FAIL" : "ok").padStart(7),
        (r.period.length ? "FAIL" : "ok").padStart(7),
        (r.innuendo.length ? "FAIL" : "ok").padStart(9),
        "|",
        fmt(j?.surprise),
        fmt(j?.warmth),
        fmt(j?.fit),
        fmt(j?.puns),
        fmt(j?.poem),
        `${fmt(avg(j))}${delta(avg(j), avg(was?.judge))}`,
      ].join(" "),
    );
  }
  const judged = results.filter((r) => r.judge);
  if (judged.length) {
    const mean = (f: (j: Judgement) => number) => judged.reduce((s, r) => s + f(r.judge as Judgement), 0) / judged.length;
    console.log(`${"average".padEnd(77)}| ${[mean((j) => j.surprise), mean((j) => j.warmth), mean((j) => j.fit), mean((j) => j.puns), mean((j) => j.poem)].map(fmt).join(" ")} ${fmt(mean((j) => avg(j) as number))}`);
  }
  console.log("");
  for (const r of results) {
    const notes = [...r.recall.missed.map((s) => `missed: ${s}`), ...hardFailures(r), ...r.warnings, ...(r.judge ? [`judge: ${r.judge.notes}`] : [])];
    if (notes.length) console.log(`${r.id}\n${notes.map((n) => `  - ${n}`).join("\n")}`);
  }
}

await main();

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { generatePunWithClaude } from "../src/claude.js";
import { PROMPT_VERSION } from "../src/prompt.js";
import {
  DEFAULT_ANTHROPIC_MODEL,
  type ChilliLevel,
  type PunResponse,
} from "../src/types.js";
import { runHardChecks, type HardCheckResult } from "./checks.js";
import {
  averageScores,
  judgePunWithClaude,
  type JudgeResult,
  type JudgeScores,
} from "./judge.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATASET_PATH = resolve(__dirname, "dataset.json");
const RESULTS_DIR = resolve(__dirname, "results");
const LATEST_PATH = resolve(RESULTS_DIR, "latest.json");

function loadDotEnvFiles() {
  const candidates = [
    resolve(__dirname, "../../../.env"),
    resolve(__dirname, "../.env"),
    resolve(__dirname, "../.dev.vars"),
  ];
  for (const filePath of candidates) {
    if (!existsSync(filePath)) continue;
    const lines = readFileSync(filePath, "utf8").split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  }
}

loadDotEnvFiles();

export interface EvalCase {
  id: string;
  category: "group-chat" | "work-slack" | "meeting-notes" | "email";
  chilli: ChilliLevel;
  context?: string;
  text: string;
}

export interface EvalItemResult {
  id: string;
  category: EvalCase["category"];
  chilli: ChilliLevel;
  context?: string;
  text: string;
  output: PunResponse | null;
  error?: string;
  durationMs: number;
  hardChecks: HardCheckResult;
  judge: JudgeResult | null;
}

export interface EvalRunReport {
  runId: string;
  timestamp: string;
  mode: "direct" | "url" | "mock";
  target: string;
  promptVersion: string;
  model: string;
  count: number;
  summary: {
    hardCheckPassRate: number;
    hardChecksPassed: number;
    judgeAverages: JudgeScores & { overall: number };
  };
  results: EvalItemResult[];
}

interface CliArgs {
  url?: string;
  mock: boolean;
  limit?: number;
  concurrency: number;
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = { mock: false, concurrency: 3 };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--url" && argv[i + 1]) {
      args.url = argv[++i];
    } else if (arg?.startsWith("--url=")) {
      args.url = arg.slice("--url=".length);
    } else if (arg === "--mock") {
      args.mock = true;
    } else if (arg === "--limit" && argv[i + 1]) {
      args.limit = Number(argv[++i]);
    } else if (arg?.startsWith("--limit=")) {
      args.limit = Number(arg.slice("--limit=".length));
    } else if (arg === "--concurrency" && argv[i + 1]) {
      args.concurrency = Math.max(1, Number(argv[++i]));
    }
  }
  return args;
}

const MOCK_PUNS: Record<string, { output: PunResponse; judge: JudgeResult }> = {
  "gc-01": {
    output: {
      pun: "Three kilos of spuds? Sounds like Barnaby is really trying to mash expectations.",
      meanings: [
        "Mashing potatoes for Sunday roast",
        "Smashing/exceeding everyone's expectations",
      ],
      why: "'Mash' links potato preparation with smashing expectations.",
    },
    judge: {
      scores: { ambiguity: 4, distinctiveness: 4, fit: 5, chilli: 5, groan: 4 },
      average: 4.4,
      notes: "Clean dad-joke twist rooted directly in the potato panic.",
    },
  },
  "gc-02": {
    output: {
      pun: "Skipping the flysheet in June? That camping trip really went in-tentsly wrong.",
      meanings: [
        "Happening inside a leaking tent",
        "Going intensely/severely wrong",
      ],
      why: "'In-tentsly' bridges camping gear and extreme misfortune.",
    },
    judge: {
      scores: { ambiguity: 4, distinctiveness: 3, fit: 4, chilli: 4, groan: 3 },
      average: 3.6,
      notes: "Fits the soggy tent story, though 'in-tents' is a familiar cliché.",
    },
  },
  "gc-03": {
    output: {
      pun: "Nine strokes behind and arguing with a teen? Sounds like his dating game is way below par.",
      meanings: [
        "Golf scoring term for strokes relative to the course",
        "Substandard romantic performance",
      ],
      why: "'Below par' bridges mini-golf scoring with a disastrous date.",
    },
    judge: {
      scores: { ambiguity: 5, distinctiveness: 4, fit: 5, chilli: 3, groan: 4 },
      average: 4.2,
      notes: "Crisp double meaning on par, though slightly mild for chilli 3.",
    },
  },
  "gc-04": {
    output: {
      pun: "If Clint Yeastwood gets evicted, he'll just have to prove himself somewhere else.",
      meanings: [
        "Bread dough rising/proving before baking",
        "Earning respect and demonstrating worth",
      ],
      why: "'Prove' connects sourdough fermentation with earning your keep.",
    },
    judge: {
      scores: { ambiguity: 5, distinctiveness: 5, fit: 5, chilli: 5, groan: 5 },
      average: 5.0,
      notes: "Textbook Kao-Levy-Goodman distinctiveness between baking and proving worth.",
    },
  },
  "ws-01": {
    output: {
      pun: "Good call rolling back—nobody wants a Friday deploy leaving the team out of cache.",
      meanings: [
        "Running out of fast memory cache after a stampede",
        "Running out of cash/money on a pricing service",
      ],
      why: "'Out of cache' bridges the pricing service cache stampede and running out of cash.",
    },
    judge: {
      scores: { ambiguity: 5, distinctiveness: 4, fit: 5, chilli: 5, groan: 4 },
      average: 4.6,
      notes: "Work-safe homophone that hits both pricing and caching cleanly.",
    },
  },
  "mn-02": {
    output: {
      pun: "Forty minutes debating dark mode with Night Shift on? Sounds like the whole meeting was a bit shady.",
      meanings: [
        "Colour shades and dark-mode UI palettes",
        "Questionable or dubiously productive",
      ],
      why: "'Shady' links screen colour shades with a wasted 40-minute debate.",
    },
    judge: {
      scores: { ambiguity: 4, distinctiveness: 4, fit: 5, chilli: 5, groan: 4 },
      average: 4.4,
      notes: "Lands nicely at the end of the line and fits the Night Shift mishap.",
    },
  },
  "em-02": {
    output: {
      pun: "Microwaving mackerel on floor two? Something about that lunch break smells a little fishy.",
      meanings: [
        "Literal odour of reheated mackerel",
        "Suspicious or questionable office behaviour",
      ],
      why: "'Fishy' pairs the literal mackerel stench with suspicious etiquette.",
    },
    judge: {
      scores: { ambiguity: 4, distinctiveness: 2, fit: 4, chilli: 5, groan: 2 },
      average: 3.4,
      notes: "Predictable stock pun—low distinctiveness since fish and fishy overlap.",
    },
  },
};

function buildFallbackMock(c: EvalCase): {
  output: PunResponse;
  judge: JudgeResult;
} {
  const preset = MOCK_PUNS[c.id];
  if (preset) return preset;
  const word =
    c.text
      .replace(/[^a-zA-Z\s]/g, " ")
      .split(/\s+/)
      .find((w) => w.length >= 6) ?? "story";
  const scores: JudgeScores = {
    ambiguity: 3,
    distinctiveness: 3,
    fit: 4,
    chilli: 4,
    groan: 3,
  };
  return {
    output: {
      pun: `Looks like that ${word.toLowerCase()} really raised the stakes for everyone involved.`,
      meanings: [
        `Literal situation involving ${word.toLowerCase()} from the text`,
        "Gambling/risk metaphor for escalating consequences",
      ],
      why: `Mock fallback pun linking '${word.toLowerCase()}' to raising the stakes (run without --mock for live Claude output).`,
    },
    judge: {
      scores,
      average: averageScores(scores),
      notes: "Mock evaluation placeholder (set ANTHROPIC_API_KEY for live scores).",
    },
  };
}

async function generateForCase(
  evalCase: EvalCase,
  args: CliArgs,
  apiKey: string | undefined,
  model: string
): Promise<{ output: PunResponse | null; error?: string; durationMs: number }> {
  const startedAt = Date.now();
  if (args.mock) {
    return {
      output: buildFallbackMock(evalCase).output,
      durationMs: 12,
    };
  }

  const payload = {
    text: evalCase.text,
    chilli: evalCase.chilli,
    context: evalCase.context,
  };

  try {
    if (args.url) {
      const endpoint = `${args.url.replace(/\/+$/, "")}/pundora/api/v1/pun`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const durationMs = Date.now() - startedAt;
      if (!response.ok) {
        const errText = await response.text();
        return {
          output: null,
          error: `HTTP ${response.status}: ${errText}`,
          durationMs,
        };
      }
      const body = (await response.json()) as PunResponse;
      return { output: body, durationMs };
    }

    if (!apiKey) {
      return {
        output: null,
        error: "HTTP 503: ANTHROPIC_API_KEY is not set",
        durationMs: Date.now() - startedAt,
      };
    }

    const body = await generatePunWithClaude({
      apiKey,
      model,
      request: payload,
    });
    return { output: body, durationMs: Date.now() - startedAt };
  } catch (err) {
    return {
      output: null,
      error: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - startedAt,
    };
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (nextIndex < items.length) {
      const current = nextIndex++;
      results[current] = await worker(items[current]!, current);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => runWorker()
  );
  await Promise.all(workers);
  return results;
}

function pad(str: string, width: number): string {
  if (str.length >= width) return str.slice(0, width - 1) + "…";
  return str.padEnd(width, " ");
}

function formatDelta(current: number, previous?: number): string {
  if (previous === undefined) return "";
  const diff = current - previous;
  if (Math.abs(diff) < 0.005) return " (=)";
  return ` (${diff > 0 ? "+" : ""}${diff.toFixed(2)})`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  const model = process.env.ANTHROPIC_MODEL?.trim() || DEFAULT_ANTHROPIC_MODEL;

  if (!args.mock && !args.url && !apiKey) {
    console.error(
      "Error: ANTHROPIC_API_KEY is not set.\n" +
        "Run with ANTHROPIC_API_KEY=... pnpm eval, pass --url https://..., or pass --mock for a dry run."
    );
    process.exit(1);
  }

  const allCases = JSON.parse(readFileSync(DATASET_PATH, "utf8")) as EvalCase[];
  const cases =
    args.limit && args.limit > 0 ? allCases.slice(0, args.limit) : allCases;

  let previousReport: EvalRunReport | null = null;
  if (existsSync(LATEST_PATH)) {
    try {
      previousReport = JSON.parse(
        readFileSync(LATEST_PATH, "utf8")
      ) as EvalRunReport;
    } catch {
      previousReport = null;
    }
  }

  const mode = args.mock ? "mock" : args.url ? "url" : "direct";
  const target = args.mock ? "mock" : (args.url ?? "local-handler");

  console.log(
    `\nPundora Eval Suite — ${cases.length} cases | mode=${mode} | prompt=${PROMPT_VERSION} | model=${model}\n`
  );

  const results = await mapWithConcurrency(
    cases,
    args.concurrency,
    async (c) => {
      const gen = await generateForCase(c, args, apiKey, model);
      const hardChecks = runHardChecks(gen.output);

      let judge: JudgeResult | null = null;
      if (gen.output) {
        if (args.mock) {
          judge = buildFallbackMock(c).judge;
        } else if (apiKey) {
          try {
            judge = await judgePunWithClaude({
              apiKey,
              input: { text: c.text, chilli: c.chilli, context: c.context },
              output: gen.output,
            });
          } catch (err) {
            console.warn(
              `[warn] Judge failed for ${c.id}: ${err instanceof Error ? err.message : String(err)}`
            );
          }
        }
      }

      return {
        id: c.id,
        category: c.category,
        chilli: c.chilli,
        context: c.context,
        text: c.text,
        output: gen.output,
        error: gen.error,
        durationMs: gen.durationMs,
        hardChecks,
        judge,
      } satisfies EvalItemResult;
    }
  );

  // Print table
  console.log(
    [
      pad("ID", 7),
      pad("Category", 14),
      pad("🌶️", 3),
      pad("Hard", 5),
      pad("Amb", 4),
      pad("Dst", 4),
      pad("Fit", 4),
      pad("Chl", 4),
      pad("Grn", 4),
      pad("Avg", 5),
      "Pun",
    ].join(" ")
  );
  console.log("-".repeat(110));

  for (const r of results) {
    const s = r.judge?.scores;
    console.log(
      [
        pad(r.id, 7),
        pad(r.category, 14),
        pad(String(r.chilli), 3),
        pad(r.hardChecks.passed ? "PASS" : "FAIL", 5),
        pad(s ? String(s.ambiguity) : "-", 4),
        pad(s ? String(s.distinctiveness) : "-", 4),
        pad(s ? String(s.fit) : "-", 4),
        pad(s ? String(s.chilli) : "-", 4),
        pad(s ? String(s.groan) : "-", 4),
        pad(r.judge ? r.judge.average.toFixed(1) : "-", 5),
        r.output ? pad(r.output.pun, 52) : pad(`ERR: ${r.error ?? "failed"}`, 52),
      ].join(" ")
    );
  }

  const hardPassed = results.filter((r) => r.hardChecks.passed).length;
  const judged = results.filter((r) => r.judge !== null);
  const avgOf = (fn: (s: JudgeScores) => number) =>
    judged.length === 0
      ? 0
      : Number(
          (
            judged.reduce((acc, r) => acc + fn(r.judge!.scores), 0) /
            judged.length
          ).toFixed(2)
        );

  const judgeAverages = {
    ambiguity: avgOf((s) => s.ambiguity),
    distinctiveness: avgOf((s) => s.distinctiveness),
    fit: avgOf((s) => s.fit),
    chilli: avgOf((s) => s.chilli),
    groan: avgOf((s) => s.groan),
    overall:
      judged.length === 0
        ? 0
        : Number(
            (
              judged.reduce((acc, r) => acc + r.judge!.average, 0) /
              judged.length
            ).toFixed(2)
          ),
  };

  const prev = previousReport?.summary.judgeAverages;

  console.log("-".repeat(110));
  console.log(
    `Hard checks: ${hardPassed}/${results.length} (${((hardPassed / results.length) * 100).toFixed(0)}%)`
  );
  if (judged.length > 0) {
    console.log(
      `Averages (n=${judged.length}): ` +
        `Amb=${judgeAverages.ambiguity.toFixed(2)}${formatDelta(judgeAverages.ambiguity, prev?.ambiguity)} | ` +
        `Dst=${judgeAverages.distinctiveness.toFixed(2)}${formatDelta(judgeAverages.distinctiveness, prev?.distinctiveness)} | ` +
        `Fit=${judgeAverages.fit.toFixed(2)}${formatDelta(judgeAverages.fit, prev?.fit)} | ` +
        `Chl=${judgeAverages.chilli.toFixed(2)}${formatDelta(judgeAverages.chilli, prev?.chilli)} | ` +
        `Grn=${judgeAverages.groan.toFixed(2)}${formatDelta(judgeAverages.groan, prev?.groan)} | ` +
        `Overall=${judgeAverages.overall.toFixed(2)}${formatDelta(judgeAverages.overall, prev?.overall)}`
    );
  } else {
    console.log(
      "Judge skipped (set ANTHROPIC_API_KEY to enable Claude judging)."
    );
  }

  const timestamp = new Date().toISOString();
  const runId = `run-${timestamp.replace(/[:.]/g, "-")}`;
  const report: EvalRunReport = {
    runId,
    timestamp,
    mode,
    target,
    promptVersion: PROMPT_VERSION,
    model,
    count: results.length,
    summary: {
      hardCheckPassRate: Number(((hardPassed / results.length) * 100).toFixed(1)),
      hardChecksPassed: hardPassed,
      judgeAverages,
    },
    results,
  };

  mkdirSync(RESULTS_DIR, { recursive: true });
  writeFileSync(LATEST_PATH, JSON.stringify(report, null, 2));
  writeFileSync(
    resolve(RESULTS_DIR, `${runId}.json`),
    JSON.stringify(report, null, 2)
  );
  console.log(`\nSaved results to workers/api/evals/results/latest.json`);
  console.log(`Grade them interactively with: pnpm eval:grade\n`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

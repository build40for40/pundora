import { createServer } from "node:http";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { EvalRunReport } from "./run.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const RESULTS_DIR = resolve(__dirname, "results");
const LATEST_PATH = resolve(RESULTS_DIR, "latest.json");
const BASELINE_PATH = resolve(__dirname, "baseline-v0.3.json");
const GRADER_HTML_PATH = resolve(__dirname, "grader.html");

export interface HumanGrade {
  verdict: "gold" | "solid" | "meh" | "miss";
  scores: {
    ambiguity: number;
    distinctiveness: number;
    fit: number;
    chilli: number;
    groan: number;
  };
  notes: string;
  suggestedPun?: string;
  gradedAt: string;
}

export interface HumanGradesStore {
  grader: string;
  updatedAt: string;
  runId: string;
  promptVersion: string;
  grades: Record<string, HumanGrade>;
}

function readJsonSafe<T>(path: string, fallback: T): T {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function sanitizeGraderName(raw: string | null | undefined): string {
  const cleaned = (raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return cleaned || "default";
}

function gradesFileFor(grader: string): string {
  const safe = sanitizeGraderName(grader);
  return safe === "default"
    ? resolve(RESULTS_DIR, "human-grades.json")
    : resolve(RESULTS_DIR, `human-grades-${safe}.json`);
}

function listAvailableRuns(): Array<{ id: string; label: string; path: string }> {
  const runs: Array<{ id: string; label: string; path: string }> = [];

  if (existsSync(LATEST_PATH)) {
    runs.push({ id: "latest", label: "latest.json (local)", path: LATEST_PATH });
  }

  if (existsSync(RESULTS_DIR)) {
    const files = readdirSync(RESULTS_DIR)
      .filter((f) => f.startsWith("run-") && f.endsWith(".json"))
      .sort()
      .reverse()
      .slice(0, 15);
    for (const file of files) {
      runs.push({
        id: file,
        label: file,
        path: resolve(RESULTS_DIR, file),
      });
    }
  }

  const baselines = readdirSync(__dirname)
    .filter((f) => f.startsWith("baseline-") && f.endsWith(".json"))
    .sort()
    .reverse();
  for (const file of baselines) {
    runs.push({
      id: file,
      label: `${file} (checked-in baseline)`,
      path: resolve(__dirname, file),
    });
  }

  return runs;
}

function resolveRunPath(runParam: string | null): {
  id: string;
  path: string | null;
} {
  const runs = listAvailableRuns();
  if (runParam) {
    const exact = runs.find((r) => r.id === runParam);
    if (exact) return { id: exact.id, path: exact.path };
  }
  if (existsSync(LATEST_PATH)) return { id: "latest", path: LATEST_PATH };
  if (existsSync(BASELINE_PATH)) {
    return { id: basename(BASELINE_PATH), path: BASELINE_PATH };
  }
  return { id: "none", path: runs[0]?.path ?? null };
}

function parsePort(argv: string[]): number {
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--port" && argv[i + 1]) {
      return Number(argv[i + 1]) || 4040;
    }
    if (argv[i]?.startsWith("--port=")) {
      return Number(argv[i]!.slice("--port=".length)) || 4040;
    }
  }
  return Number(process.env.PORT) || 4040;
}

function buildFeedbackMarkdown(
  report: EvalRunReport | null,
  store: HumanGradesStore
): string {
  if (!report) return "# Pundora Human Grading Feedback\n\nNo eval run loaded.\n";

  const entries = report.results
    .map((item) => ({ item, grade: store.grades[item.id] }))
    .filter(
      (
        e
      ): e is {
        item: EvalRunReport["results"][number];
        grade: HumanGrade;
      } => Boolean(e.grade)
    );

  const lines: string[] = [
    `# Pundora Human Grading Feedback`,
    `- **Grader:** \`${store.grader || "default"}\``,
    `- **Run:** \`${report.runId}\` (${report.mode}, prompt \`${report.promptVersion}\`)`,
    `- **Graded:** ${entries.length} / ${report.results.length} cases`,
    "",
  ];

  if (entries.length === 0) {
    lines.push("No items graded yet.");
    return lines.join("\n");
  }

  const dims = [
    "ambiguity",
    "distinctiveness",
    "fit",
    "chilli",
    "groan",
  ] as const;
  lines.push("## Human vs AI Judge Averages");
  lines.push("| Dimension | Human Avg | AI Judge Avg | Delta (Human - AI) |");
  lines.push("|---|---:|---:|---:|");
  for (const d of dims) {
    const hAvg =
      entries.reduce((acc, e) => acc + e.grade.scores[d], 0) / entries.length;
    const withJudge = entries.filter((e) => e.item.judge);
    const jAvg = withJudge.length
      ? withJudge.reduce((acc, e) => acc + e.item.judge!.scores[d], 0) /
        withJudge.length
      : null;
    const delta = jAvg !== null ? (hAvg - jAvg).toFixed(2) : "—";
    lines.push(
      `| ${d} | ${hAvg.toFixed(2)} | ${jAvg !== null ? jAvg.toFixed(2) : "—"} | ${delta} |`
    );
  }
  lines.push("");

  const verdicts = { gold: 0, solid: 0, meh: 0, miss: 0 };
  for (const e of entries) verdicts[e.grade.verdict]++;
  lines.push(
    `**Verdicts:** 🔥 Gold: ${verdicts.gold} · 👍 Solid: ${verdicts.solid} · 😐 Meh: ${verdicts.meh} · 👎 Miss: ${verdicts.miss}`
  );
  lines.push("");

  lines.push("## Detailed Human Feedback");
  for (const { item, grade } of entries) {
    const hAvg = (
      (grade.scores.ambiguity +
        grade.scores.distinctiveness +
        grade.scores.fit +
        grade.scores.chilli +
        grade.scores.groan) /
      5
    ).toFixed(1);
    const jAvg = item.judge ? item.judge.average.toFixed(1) : "n/a";
    lines.push(
      `### [${item.id}] (${item.category}, chilli ${item.chilli}) — ${grade.verdict.toUpperCase()} | Human ${hAvg} vs AI ${jAvg}`
    );
    lines.push(`- **Input:** ${item.text}`);
    lines.push(`- **Pun:** ${item.output?.pun ?? "(none)"}`);
    lines.push(
      `- **Human scores:** Amb=${grade.scores.ambiguity}, Dst=${grade.scores.distinctiveness}, Fit=${grade.scores.fit}, Chl=${grade.scores.chilli}, Grn=${grade.scores.groan}`
    );
    if (grade.notes.trim()) {
      lines.push(`- **Notes:** ${grade.notes.trim()}`);
    }
    if (grade.suggestedPun?.trim()) {
      lines.push(`- **Human suggested pun:** ${grade.suggestedPun.trim()}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

const port = parsePort(process.argv.slice(2));

const server = createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);

  if (
    req.method === "GET" &&
    (url.pathname === "/" || url.pathname === "/index.html")
  ) {
    const html = readFileSync(GRADER_HTML_PATH, "utf8");
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/eval-data") {
    const runs = listAvailableRuns();
    const selected = resolveRunPath(url.searchParams.get("run"));
    const grader = sanitizeGraderName(url.searchParams.get("grader"));
    const report = selected.path
      ? readJsonSafe<EvalRunReport | null>(selected.path, null)
      : null;
    const gradesPath = gradesFileFor(grader);
    const grades = readJsonSafe<HumanGradesStore>(gradesPath, {
      grader,
      updatedAt: new Date().toISOString(),
      runId: report?.runId ?? "none",
      promptVersion: report?.promptVersion ?? "unknown",
      grades: {},
    });
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    res.end(
      JSON.stringify({
        report,
        grades,
        selectedRun: selected.id,
        availableRuns: runs.map(({ id, label }) => ({ id, label })),
        gradesFile: `workers/api/evals/results/${basename(gradesPath)}`,
      })
    );
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/grades") {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => {
      try {
        const parsed = JSON.parse(body) as HumanGradesStore;
        const grader = sanitizeGraderName(parsed.grader);
        const gradesPath = gradesFileFor(grader);
        mkdirSync(RESULTS_DIR, { recursive: true });
        parsed.grader = grader;
        parsed.updatedAt = new Date().toISOString();
        writeFileSync(gradesPath, JSON.stringify(parsed, null, 2));
        res.writeHead(200, {
          "content-type": "application/json; charset=utf-8",
        });
        res.end(
          JSON.stringify({
            ok: true,
            savedTo: `workers/api/evals/results/${basename(gradesPath)}`,
          })
        );
      } catch (err) {
        res.writeHead(400, {
          "content-type": "application/json; charset=utf-8",
        });
        res.end(
          JSON.stringify({
            error: err instanceof Error ? err.message : "Invalid JSON",
          })
        );
      }
    });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/export-feedback") {
    const selected = resolveRunPath(url.searchParams.get("run"));
    const grader = sanitizeGraderName(url.searchParams.get("grader"));
    const report = selected.path
      ? readJsonSafe<EvalRunReport | null>(selected.path, null)
      : null;
    const grades = readJsonSafe<HumanGradesStore>(gradesFileFor(grader), {
      grader,
      updatedAt: new Date().toISOString(),
      runId: report?.runId ?? "none",
      promptVersion: report?.promptVersion ?? "unknown",
      grades: {},
    });
    const markdown = buildFeedbackMarkdown(report, grades);
    res.writeHead(200, { "content-type": "text/markdown; charset=utf-8" });
    res.end(markdown);
    return;
  }

  res.writeHead(404, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify({ error: "Not found" }));
});

const defaultRun = resolveRunPath(null);
server.listen(port, "127.0.0.1", () => {
  console.log(`\n🌶️  Pundora Human Grader running at http://127.0.0.1:${port}`);
  console.log(`   Default eval run: ${defaultRun.id}`);
  console.log(`   Grades saved to:  workers/api/evals/results/human-grades[-<name>].json\n`);
});

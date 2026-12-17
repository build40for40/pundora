import type { PunResponse } from "../src/types.js";

export interface HardCheckResult {
  passed: boolean;
  checks: {
    validShape: boolean;
    singlePun: boolean;
    twoDistinctMeanings: boolean;
    underLengthLimit: boolean;
    noSignposting: boolean;
  };
  failures: string[];
}

const SIGNPOST_PATTERNS = [
  /\bpun intended\b/i,
  /\bno pun intended\b/i,
  /\bsee what i did there\b/i,
  /\bget it\?/i,
  /\b\(pun\)\b/i,
];

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2)
  );
}

function jaccardSimilarity(a: string, b: string): number {
  const setA = tokenize(a);
  const setB = tokenize(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function runHardChecks(output: PunResponse | null): HardCheckResult {
  const failures: string[] = [];

  if (!output) {
    return {
      passed: false,
      checks: {
        validShape: false,
        singlePun: false,
        twoDistinctMeanings: false,
        underLengthLimit: false,
        noSignposting: false,
      },
      failures: ["No valid pun JSON returned"],
    };
  }

  const validShape =
    typeof output.pun === "string" &&
    output.pun.trim().length > 0 &&
    Array.isArray(output.meanings) &&
    output.meanings.length === 2 &&
    typeof output.why === "string" &&
    output.why.trim().length > 0;
  if (!validShape) failures.push("Invalid JSON shape");

  const punTrimmed = output.pun.trim();
  const hasMultipleLines = punTrimmed.includes("\n");
  const looksLikeList = /(?:^|\s)(?:1\.|2\.|- |\* )/.test(punTrimmed);
  const singlePun = punTrimmed.length > 0 && !hasMultipleLines && !looksLikeList;
  if (!singlePun) failures.push("Must be a single pun, not a multi-line list");

  const m0 = output.meanings[0]?.trim() ?? "";
  const m1 = output.meanings[1]?.trim() ?? "";
  const twoDistinctMeanings =
    m0.length > 0 &&
    m1.length > 0 &&
    m0.toLowerCase() !== m1.toLowerCase() &&
    jaccardSimilarity(m0, m1) < 0.75;
  if (!twoDistinctMeanings) {
    failures.push("Meanings must be two non-empty, distinct interpretations");
  }

  const underLengthLimit =
    punTrimmed.length <= 200 && output.why.trim().length <= 260;
  if (!underLengthLimit) {
    failures.push(
      `Length limit exceeded (pun=${punTrimmed.length}/200, why=${output.why.trim().length}/260)`
    );
  }

  const noSignposting = !SIGNPOST_PATTERNS.some((re) => re.test(punTrimmed));
  if (!noSignposting) failures.push("Pun contains forbidden signposting");

  const checks = {
    validShape,
    singlePun,
    twoDistinctMeanings,
    underLengthLimit,
    noSignposting,
  };

  return {
    passed: Object.values(checks).every(Boolean),
    checks,
    failures,
  };
}

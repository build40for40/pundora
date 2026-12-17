import { describe, expect, it } from "vitest";
import { runHardChecks } from "../evals/checks.js";

describe("eval hard checks", () => {
  it("passes a clean, distinct, single-line pun", () => {
    const res = runHardChecks({
      pun: "Maybe give the release another night to prove itself.",
      meanings: [
        "Bread dough resting and rising before baking",
        "Software demonstrating readiness before launch",
      ],
      why: "'Prove' bridges sourdough fermentation with convincing a sceptical team.",
    });
    expect(res.passed).toBe(true);
    expect(res.failures).toEqual([]);
  });

  it("fails signposting, duplicate meanings, and multi-line puns", () => {
    const res = runHardChecks({
      pun: "1. That joke was cheesy (pun intended)\n2. Another pun",
      meanings: [
        "A funny joke about cheddar cheese",
        "A funny joke about cheddar cheese",
      ],
      why: "Explains the joke.",
    });
    expect(res.passed).toBe(false);
    expect(res.checks.singlePun).toBe(false);
    expect(res.checks.twoDistinctMeanings).toBe(false);
    expect(res.checks.noSignposting).toBe(false);
  });

  it("fails when output is null", () => {
    const res = runHardChecks(null);
    expect(res.passed).toBe(false);
    expect(res.checks.validShape).toBe(false);
  });
});

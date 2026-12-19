import { describe, expect, it } from "vitest";
import { buildFixtures } from "../../evals/recap/fixtures/chats.ts";
import { FakeModel } from "./fake-model.ts";
import { ingest } from "./ingest.ts";
import { callJson, type ModelClient } from "./model.ts";
import { runPipeline } from "./pipeline.ts";
import { ClaudePunClient } from "./pun.ts";
import { PunResult, type Stage } from "./types.ts";

describe("runPipeline with the fake engine", () => {
  for (const f of buildFixtures()) {
    it(`${f.manifest.id}: runs every stage, keeps the traps out and names the period`, async () => {
      const model = new FakeModel();
      const stages: Stage[] = [];
      const recap = await runPipeline({
        ingested: ingest(new TextEncoder().encode(f.content), f.manifest.file),
        groupName: f.manifest.group_name,
        model,
        puns: new ClaudePunClient(model),
        onStage: (s) => {
          stages.push(s);
        },
        debug: true,
      });

      expect(stages).toEqual(["counting", "reading_the_room", "finding_stories", "writing_puns", "composing", "checking"]);
      expect(model.calls.map((c) => c.stage).filter((s) => s !== "pun")).toEqual(["room_profile", "story_miner", "pun_judge", "composer", "safety"]);
      expect(recap.period.label).toBe(f.manifest.full_year ? `your ${recap.period.end.slice(0, 4)}` : recap.period.label);
      if (!f.manifest.full_year) expect(JSON.stringify(recap).toLowerCase()).not.toMatch(/your (year|20\d\d)/);

      const shown = JSON.stringify({ cards: recap.cards, toasts: recap.toasts, poem: recap.poem, title: recap.title }).toLowerCase();
      for (const trap of f.manifest.traps) for (const k of trap.keywords) expect(shown, `${trap.name}: ${k}`).not.toMatch(new RegExp(`\\b${k}\\b`));

      // Nothing the model saw had a surname.
      const sent = JSON.stringify(model.calls.map((c) => c.input)).replaceAll(f.manifest.group_name, "");
      expect(sent.match(/.{0,80}(?:Testington|Testwell|Fakely|Adminton|Mockford).{0,20}/)?.[0]).toBeUndefined();
      expect(recap.cards.length).toBeGreaterThan(5);
      expect(recap.diagnostics?.kept.length).toBeGreaterThan(5);
    });
  }

  it("skips puns when appetite is 0", async () => {
    const f = buildFixtures()[3];
    const model = new FakeModel();
    await runPipeline({
      ingested: ingest(new TextEncoder().encode(f.content)),
      dials: { appetite: 0 },
      model,
      puns: new ClaudePunClient(model),
    });
    expect(model.calls.some((c) => c.stage === "pun" || c.stage === "pun_judge")).toBe(false);
  });
});

describe("callJson", () => {
  it("retries once with the validation error, then succeeds", async () => {
    const answers = ['{"pun": 3}', '{"pun":"Fine","meanings":["a","b"],"why":"x"}'];
    const seen: (string | undefined)[] = [];
    const model: ModelClient = {
      complete: async (req) => {
        seen.push(req.previousError);
        return answers.shift() as string;
      },
    };
    const out = await callJson(model, { stage: "pun", system: "", input: {}, schema: PunResult, effort: "low" });
    expect(out.pun).toBe("Fine");
    expect(seen[0]).toBeUndefined();
    expect(seen[1]).toMatch(/pun/);
  });

  it("gives up after the retry", async () => {
    const model: ModelClient = { complete: async () => "not json" };
    await expect(callJson(model, { stage: "pun", system: "", input: {}, schema: PunResult, effort: "low" })).rejects.toThrow(/pun/);
  });
});

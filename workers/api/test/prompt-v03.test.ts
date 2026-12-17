import { describe, expect, it } from "vitest";
import {
  buildMeetingSystemPrompt,
  buildMeetingUserPrompt,
  buildRecapSystemPromptV03,
  buildSinglePunSystemPrompt,
  CHILLI_DIALS,
  PUN_CORE_V03,
} from "../src/prompt-v03.js";
import { DEFAULT_CHILLI, DEFAULT_DIALS } from "../src/types.js";

describe("prompt v0.3", () => {
  it("gives all pun paths the same pun core", () => {
    expect(buildRecapSystemPromptV03().startsWith(PUN_CORE_V03)).toBe(true);
    expect(buildMeetingSystemPrompt().startsWith(PUN_CORE_V03)).toBe(true);
    expect(buildSinglePunSystemPrompt().startsWith(PUN_CORE_V03)).toBe(true);
  });

  it("keeps the v0.2 card contract for Wrapsody but drops the old scores", () => {
    const p = buildRecapSystemPromptV03();
    for (const field of ['"message_id"', '"card"', '"punchline"', '"pivot"', '"cover"', '"persona"', '"licence"']) expect(p).toContain(field);
    expect(p).not.toContain('"ambiguity": 0');
    expect(p).not.toContain("What is new in v0.2");
    expect(p).toContain('"funny": 0');
  });

  it("makes both apps write drafts before they pick", () => {
    for (const p of [buildRecapSystemPromptV03(), buildMeetingSystemPrompt()]) {
      expect(p.indexOf('"drafts": [')).toBeGreaterThan(0);
      expect(p.indexOf('"drafts": [')).toBeLessThan(p.indexOf('"puns": ['));
    }
  });

  it("asks for an ending in a meeting, and no cards", () => {
    const p = buildMeetingSystemPrompt();
    for (const field of ['"summary"', '"pep_talk"', '"final_pun"']) expect(p).toContain(field);
    expect(p).not.toContain('"card"');
  });

  it("matches the default dials at the default chilli level", () => {
    expect(CHILLI_DIALS[DEFAULT_CHILLI]).toEqual(DEFAULT_DIALS);
  });

  it("puts the chilli level and transcript in the user prompt", () => {
    const p = buildMeetingUserPrompt({ transcript: "[m1] Ana: hello", chilli: 2 });
    expect(p).toContain("<chilli>2</chilli>");
    expect(p).toContain("[m1] Ana: hello");
  });
});

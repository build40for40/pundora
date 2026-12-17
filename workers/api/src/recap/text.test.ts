import { describe, expect, it } from "vitest";
import { cut } from "./text.ts";

describe("cut", () => {
  it("leaves short text alone and cuts long text to n characters", () => {
    expect(cut("hello", 10)).toBe("hello");
    expect(cut("hello world", 5)).toBe("hello");
  });

  it("never splits an emoji, so the text is always valid for the API", () => {
    const text = `${"a".repeat(299)}😂 and more`;
    const out = cut(text, 300);
    expect(out).toBe(`${"a".repeat(299)}😂`);
    expect(out.isWellFormed()).toBe(true);
    // A plain slice at the same place leaves half an emoji behind.
    expect(text.slice(0, 300).isWellFormed()).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { fit, viewerPage } from "../src/viewer.ts";

describe("viewer text fit", () => {
  it("shrinks long text and never goes under the minimum", () => {
    const short = fit("Quite the racket.", 44, 22, 250, 0.62, 1.06);
    const long = fit("Samira budgeted Lawrence's edit time, so he finally gets his cut.", 44, 22, 250, 0.62, 1.06);
    expect(short).toBeGreaterThan(long);
    expect(fit("x".repeat(400), 44, 22, 250, 0.62, 1.06)).toBe(22);
  });

  it("keeps the picture and the text in their own zones, and shrinks a long number to fit", () => {
    const html = viewerPage("Chat", [
      { id: "cover", kind: "cover", colour: "baize", image: "man", title: "A title", number: "2,969", label: "Your ten weeks", alt: "a" },
      { id: "p", kind: "pun", colour: "custard", image: "owl", punchline: "Fine, owl do it.", kicker: "Ben", alt: "b" },
    ]);
    expect(html).toContain('<div class="pic"><img src=');
    expect(html).toContain('<div class="txt">');
    expect(html).toMatch(/class="num" style="font-size:calc\((\d+) \* var\(--u\)\)"/);
    const size = Number(/class="num" style="font-size:calc\((\d+)/.exec(html)![1]);
    expect(size * 5 * 0.62).toBeLessThanOrEqual(312);
    expect(html).not.toContain('class="note"');
  });
});

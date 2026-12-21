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

  it("is a full screen slideshow: one slide at a time, a progress bar, a full screen button and a hint", () => {
    const html = viewerPage("Chat", [
      { id: "a", kind: "cover", colour: "baize", title: "One", number: "5", label: "x", alt: "a" },
      { id: "b", kind: "pun", colour: "custard", punchline: "Fine, owl do it.", kicker: "Ben", alt: "b" },
      { id: "c", kind: "share", colour: "port", title: "Chat", tiles: [], alt: "c" },
    ]);
    expect(html).toContain('aria-roledescription="slideshow"');
    expect(html.match(/aria-roledescription="slide"/g)).toHaveLength(3);
    expect(html.match(/<i><b><\/b><\/i>/g)).toHaveLength(3);
    expect(html).toContain("viewport-fit=cover");
    expect(html).toContain("100dvh");
    expect(html).toContain("requestFullscreen");
    expect(html).toContain("Tap to keep going");
    expect(html).toContain("Keep unwrapping");
    expect(html).not.toContain('class="rail"');
    // It moves on by itself, and a Pause button stops it.
    expect(html).toContain('id="play"');
    expect(html).toContain("animationend");
    // Press and hold pauses, as on Instagram, and the tap that ends a hold does not turn the page.
    expect(html).toContain("pointerdown");
    expect(html).toContain("noTapUntil");
    expect(html).toContain(".deck.hold .ctl");
    // The poem is too long to read in a few seconds, so it never advances on its own.
    const poem = viewerPage("Chat", [
      { id: "a", kind: "cover", colour: "baize", title: "One", number: "5", label: "x", alt: "a" },
      { id: "p", kind: "poem", colour: "port", title: "Ode", verses: ["Verse one."], alt: "p" },
    ]);
    expect(poem.match(/data-stay/g)).toHaveLength(1);
    expect(html).not.toContain("data-stay>");
    expect(html).toContain("prefers-reduced-motion:reduce");
  });
});

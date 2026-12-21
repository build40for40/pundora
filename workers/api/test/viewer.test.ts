import { describe, expect, it } from "vitest";
import { handleRequest } from "../src/index.js";
import { viewerPage } from "../src/viewer.js";
import type { Card } from "../src/types.js";

const cards: Card[] = [
  { id: "c1", kind: "cover", colour: "baize", image: "man", number: "26", label: "messages", title: "Flat 4B (fake)", alt: "Cover" },
  { id: "c2", kind: "pun", colour: "custard", image: "pint", kicker: "Bins", punchline: "Someone has to refuse.", quote: { speaker: "Dougal", text: "rubbish" }, alt: "Pun" },
  { id: "c3", kind: "pun", colour: "violet", image: "owl", kicker: "Late", punchline: "Owl be honest.", quote: { speaker: "Tobias", text: "2am" }, alt: "Pun" },
  { id: "c4", kind: "share", colour: "port", title: "Flat 4B", tiles: [{ value: "26", label: "messages" }], alt: "Share" },
] as Card[];

describe("viewer page", () => {
  it("gives chat apps a link preview with the share picture", () => {
    const html = viewerPage("Flat 4B (fake)", cards);
    expect(html).toContain('<meta property="og:title" content="Flat 4B (fake) on Wrapsody">');
    expect(html).toContain('<meta property="og:image" content="https://wrapsody.lol/img/share.jpg">');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
  });

  it("needs nothing from outside: pictures, logos and fonts all come from the Worker", () => {
    const html = viewerPage("Flat 4B (fake)", cards);
    const loaded = [...html.matchAll(/(?:src|url)\(?=?"?(https?:\/\/[^"')\s>]+)/g)].map((m) => m[1]);
    expect(loaded).toEqual([]);
    expect(html).not.toContain("fonts.googleapis.com");
    expect(html).toContain("/api/v1/viewer/img/owl.webp");
    expect(html).toContain("/api/v1/viewer/fonts/Shrikhand-Regular.ttf");
  });

  it("serves its assets through the ASSETS binding, with a cache header, and nothing else", async () => {
    const seen: string[] = [];
    const ASSETS = {
      fetch: async (req: Request) => {
        seen.push(new URL(req.url).pathname);
        return new Response("webp", { status: 200, headers: { "content-type": "image/webp" } });
      },
    } as unknown as Fetcher;
    const ok = await handleRequest(new Request("https://example.test/api/v1/viewer/img/owl.webp"), { ASSETS });
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toContain("max-age");
    expect(seen).toEqual(["/img/owl.webp"]);
    const bad = await handleRequest(new Request("https://example.test/api/v1/viewer/secret/x.txt"), { ASSETS });
    expect(bad.status).not.toBe(200);
    expect(seen).toHaveLength(1);
  });
});

import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  renderBusiestHourSvg,
  renderTopTalkersSvg,
} from "./charts";
import {
  formatVerseLine,
  renderNotFoundHtml,
  renderWrappedHtml,
  type RendererDeck,
} from "./renderer";

function sampleDeck(): RendererDeck {
  return {
    id: "recap-demo-123",
    createdAt: "2026-12-17T12:00:00Z",
    meta: {
      chatTitle: "Product Builders",
      dateRange: "Oct–Dec 2026",
      windowNote: "8 weeks of chat",
      chilli: 2,
      roomContext: "Builders with dry humour",
      titlePun: {
        text: "You lot really shipped the bed.",
        meanings: ["deployed code", "made a mess"],
        why: "Play on shipping software and a cheeky idiom.",
      },
    },
    cards: [
      {
        type: "intro",
        chatTitle: "Product Builders",
        dateRange: "Oct–Dec 2026",
        windowNote: "8 weeks of chat",
        totalMessages: 4218,
        memberCount: 684,
        busiestDay: "Fri 13 Nov",
        titlePun: {
          text: "You lot really shipped the bed.",
          meanings: ["deployed code", "made a mess"],
          why: "Play on shipping software and a cheeky idiom.",
        },
      },
      {
        type: "top_talkers",
        talkers: [
          { name: "Sam", count: 394 },
          { name: "Alex", count: 281 },
          { name: "Priya", count: 219 },
        ],
      },
      {
        type: "busiest_hour",
        hourlyCounts: [
          12, 4, 2, 1, 0, 3, 18, 95, 240, 310, 290, 260, 230, 215, 245, 280,
          305, 270, 210, 195, 225, 260, 185, 72,
        ],
        peakHour: 9,
        peakCount: 310,
      },
      {
        type: "emoji_podium",
        topEmoji: [
          { emoji: "🔥", count: 91 },
          { emoji: "😂", count: 78 },
          { emoji: "🙌", count: 64 },
        ],
      },
      {
        type: "story",
        id: "s1",
        beat: "moments",
        signal: "spike",
        headlineStat: "Fri 13 Nov — busiest day",
        story:
          "Microsoft went down across Europe and half the group suddenly discovered the outdoors.",
        people: [{ name: "Sam", archetype: "The Instigator" }],
        quotes: ["Anyone else actually looking out a window today?"],
        pun: {
          text: "Windows crashed, so you opened a real one.",
          meanings: ["Microsoft OS", "glass in a wall"],
          why: "Double meaning on Windows.",
        },
        emoji: "🪟",
        mood: "electric",
      },
      {
        type: "story",
        id: "s2",
        beat: "turn",
        story: "Everyone chipped in to help Priya prep for her demo day.",
        people: [{ name: "Priya", archetype: "The Builder" }],
        pun: null,
        mood: "warm",
      },
      {
        type: "toasts",
        individual: [
          {
            name: "John",
            archetype: "The Lurker",
            toast:
              "John, your one post was the best of the year. Give us two in 2027.",
          },
        ],
        group:
          "Signal over noise — and the LinkedIn ban actually happens in 2027.",
      },
      {
        type: "verse",
        title: "A Year in the Chat",
        stanzas: [
          {
            lines: [
              "On Friday the thirteenth when Microsoft fell,",
              "With **Windows** shut tight, we broke out of our shell.",
            ],
          },
        ],
      },
    ],
  };
}

describe("charts", () => {
  it("escapes HTML and SVG special characters", () => {
    expect(escapeHtml(`<script>alert("x" & 'y')</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;",
    );
  });

  it("renders a valid horizontal bar SVG for top talkers", () => {
    const svg = renderTopTalkersSvg([
      { name: "Alex", count: 281 },
      { name: "Sam", count: 394 },
    ]);

    expect(svg).toContain("<svg");
    expect(svg).toContain("</svg>");
    expect(svg).toContain("Sam");
    expect(svg).toContain("394");
    expect(svg).toContain("Alex");
    expect(svg).toContain("281");
    // Leader bar uses Baize, runner-up uses Port
    expect(svg).toContain('fill="#00804d"');
    expect(svg).toContain('fill="#5c0f2c"');
  });

  it("handles empty top talkers gracefully", () => {
    const svg = renderTopTalkersSvg([]);
    expect(svg).toContain("<svg");
    expect(svg).toContain("No message counts yet");
  });

  it("renders a 24-bar hourly histogram highlighting the peak hour", () => {
    const counts = Array.from({ length: 24 }, (_, h) => (h === 14 ? 420 : h * 5));
    const svg = renderBusiestHourSvg(counts, 14);

    expect(svg).toContain("<svg");
    expect(svg).toContain("</svg>");
    const bars = svg.match(/class="hour-bar/g) ?? [];
    expect(bars).toHaveLength(24);
    expect(svg).toContain('class="hour-bar hour-bar-peak" data-hour="14"');
    expect(svg).toContain(">14:00<");
  });
});

describe("renderer", () => {
  it("gives link previews the share picture from the link's own site", () => {
    const html = renderWrappedHtml(sampleDeck(), "https://wrapsody.lol/s/recap-demo-123");
    expect(html).toContain('<meta property="og:image" content="https://wrapsody.lol/img/share.jpg">');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(renderWrappedHtml(sampleDeck())).toContain("https://wrapsody.lol/img/share.jpg");
  });

  it("renders all 7 card types with Wrapsody brand tokens and player controls", () => {
    const html = renderWrappedHtml(
      sampleDeck(),
      "https://wrapsody.lol/s/recap-demo-123",
    );

    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    // Brand fonts and palette tokens
    expect(html).toContain("Shrikhand");
    expect(html).toContain("Figtree");
    expect(html).toContain("--port: #5c0f2c");
    expect(html).toContain("--baize: #00804d");
    expect(html).toContain("--custard: #ffe14d");
    expect(html).toContain("--violet: #c3aeff");
    expect(html).toContain("prefers-reduced-motion");

    // All 7 card types present
    for (const cardType of [
      "intro",
      "top_talkers",
      "busiest_hour",
      "emoji_podium",
      "story",
      "toasts",
      "verse",
    ]) {
      expect(html).toContain(`data-card-type="${cardType}"`);
    }

    // Specific card content
    expect(html).toContain("Product Builders");
    expect(html).toContain("4,218");
    expect(html).toContain("09:00");
    expect(html).toContain("🔥");
    expect(html).toContain("Fri 13 Nov — busiest day");
    expect(html).toContain("Windows crashed, so you opened a real one.");
    expect(html).toContain("Why it works");
    expect(html).toContain("Sam · The Instigator");
    expect(html).toContain("Anyone else actually looking out a window today?");
    expect(html).toContain("John, your one post was the best of the year.");
    expect(html).toContain('<mark class="pun-word">Windows</mark>');
    expect(html).toContain(
      "https://wrapsody.lol/s/recap-demo-123",
    );
  });

  it("never assigns the same theme to two consecutive cards", () => {
    const deck = sampleDeck();
    const html = renderWrappedHtml(deck);
    const themeMatches = [
      ...html.matchAll(/<section class="story-card[^"]*"[^>]*data-theme="([^"]+)"/g),
    ].map((m) => m[1]);

    expect(themeMatches.length).toBe(deck.cards.length);
    for (let i = 1; i < themeMatches.length; i++) {
      expect(themeMatches[i]).not.toBe(themeMatches[i - 1]);
    }
  });

  it("highlights **pun** markers safely and escapes XSS in verse lines", () => {
    const line = `Look at **<img src=x onerror=alert(1)>** and <script>evil()</script> in **action**.`;
    const formatted = formatVerseLine(line);

    expect(formatted).not.toContain("<img");
    expect(formatted).not.toContain("<script>");
    expect(formatted).toContain(
      '<mark class="pun-word">&lt;img src=x onerror=alert(1)&gt;</mark>',
    );
    expect(formatted).toContain("&lt;script&gt;evil()&lt;/script&gt;");
    expect(formatted).toContain('<mark class="pun-word">action</mark>');
  });

  it("escapes XSS payloads in names, quotes, stories, and titles", () => {
    const payload = `<script>alert("xss")</script>`;
    const deck: RendererDeck = {
      id: `id-${payload}`,
      createdAt: "2026-12-17T12:00:00Z",
      meta: {
        chatTitle: `Chat ${payload}`,
        dateRange: "2026",
        titlePun: { text: `Pun ${payload}` },
      },
      cards: [
        {
          type: "intro",
          chatTitle: `Chat ${payload}`,
          dateRange: "2026",
          titlePun: { text: `Pun ${payload}` },
        },
        {
          type: "top_talkers",
          talkers: [{ name: payload, count: 42 }],
        },
        {
          type: "story",
          id: "xss-story",
          beat: "moments",
          story: `Story ${payload}`,
          quotes: [`Quote ${payload}`],
          people: [{ name: payload, archetype: payload }],
          pun: { text: `Pun ${payload}`, why: `Why ${payload}` },
        },
        {
          type: "toasts",
          individual: [{ name: payload, toast: `Toast ${payload}` }],
          group: `Group ${payload}`,
        },
        {
          type: "verse",
          title: `Title ${payload}`,
          stanzas: [{ lines: [`Line **${payload}**`] }],
        },
      ],
    };

    const html = renderWrappedHtml(deck);
    expect(html).not.toContain(`<script>alert("xss")</script>`);
    expect(html).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
  });

  it("renders a branded 404 page for missing or expired recaps", () => {
    const html = renderNotFoundHtml();

    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain("Story not found: Wrapsody");
    expect(html).toContain("404");
    expect(html).toContain("That one came undone.");
    expect(html).toContain('href="/"');
    expect(html).toContain("aria-label=\"Wrapsody\"");
  });
});

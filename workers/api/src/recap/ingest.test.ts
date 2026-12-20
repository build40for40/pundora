import { zipSync, strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { UnreadableExport, firstNamer, ingest } from "./ingest.ts";
import { periodFor } from "./window.ts";

const bytes = (s: string) => new TextEncoder().encode(s);

describe("WhatsApp iOS", () => {
  const chat = [
    "[17/03/2026, 09:41:12] Uni Lot: ‎Messages and calls are end-to-end encrypted.",
    "‎[17/03/2026, 09:41:12] Sam Jones: morning all",
    "this is a second line",
    "[17/03/2026, 09:42:00] Priya Shah: ‎image omitted",
    "[17/03/2026, 09:43:00] Priya Shah: ‎<attached: 00000012-PHOTO-2026-03-17-09-43-00.jpg>",
    "[17/03/2026, 09:44:00] Uni Lot: ‎Sam Jones removed Tom Smith",
    "[18/03/2026, 9:44:00 PM] Sam Jones: late one",
    "[18/03/2026, 21:45:00] Priya Shah: This message was deleted.",
    "[18/03/2026, 21:46:00] Priya Shah: fixed it <This message was edited>",
    "[18/03/2026, 21:47:00] Sam Jones: look https://example.com/page",
  ].join("\n");
  const { chat: parsed, removed } = ingest(bytes(chat), "_chat.txt");

  it("reads multi-line messages and strips direction marks", () => {
    expect(parsed.source).toBe("whatsapp_ios");
    expect(parsed.messages[0]).toMatchObject({ id: "m1", author: "Sam", text: "morning all\nthis is a second line" });
  });

  it("turns media lines into media", () => {
    expect(parsed.messages[1].media).toEqual([{ type: "image" }]);
    expect(parsed.messages[1].text).toBe("");
    expect(parsed.messages[2].media[0]).toMatchObject({ type: "image", name: "00000012-PHOTO-2026-03-17-09-43-00.jpg" });
  });

  it("keeps system lines apart and records removals as first names", () => {
    expect(parsed.messages.every((m) => !m.system)).toBe(true);
    expect(parsed.system.map((s) => s.kind)).toEqual(["other", "removed"]);
    expect(removed).toEqual(["Tom"]);
  });

  it("reads 12-hour times with a narrow no-break space", () => {
    expect(parsed.messages[3].ts).toBe("2026-03-18T21:44:00.000Z");
  });

  it("flags deleted and edited messages, and links", () => {
    expect(parsed.messages[4]).toMatchObject({ deleted: true, text: "" });
    expect(parsed.messages[5]).toMatchObject({ edited: true, text: "fixed it" });
    expect(parsed.messages[6].media).toEqual([{ type: "link", name: "https://example.com/page" }]);
  });
});

describe("WhatsApp Android", () => {
  const chat = [
    "17/03/2026, 09:41 - Messages and calls are end-to-end encrypted.",
    "17/03/2026, 09:41 - Sam: hi",
    "17/03/2026, 09:42 - Sam: <Media omitted>",
    "17/03/2026, 09:43 - Sam added Priya",
    "13/04/2026, 21:00 - Priya: IMG-20260413-WA0001.jpg (file attached)",
    "nice one",
    "12/04/2026, 21:00 - Bob left",
    "12/04/2026, 20:59 - Bob: bye then",
  ].join("\n");
  const { chat: parsed } = ingest(bytes(chat));

  it("parses, sorts by time and classifies system lines", () => {
    expect(parsed.source).toBe("whatsapp_android");
    expect(parsed.messages.map((m) => m.author)).toEqual(["Sam", "Sam", "Bob", "Priya"]);
    expect(parsed.messages[1].media).toEqual([{ type: "image" }]);
    expect(parsed.messages[3]).toMatchObject({ text: "nice one", media: [{ type: "image", name: "IMG-20260413-WA0001.jpg" }] });
    expect(parsed.system.map((s) => [s.kind, s.subject])).toEqual([
      ["other", undefined],
      ["join", "Priya"],
      ["leave", "Bob"],
    ]);
  });

  it("works out month-first dates", () => {
    const us = ["12/25/2026, 09:41 - Sam: merry christmas", "12/26/2026, 10:00 - Al: and to you"].join("\n");
    expect(ingest(bytes(us)).chat.messages[0].ts).toBe("2026-12-25T09:41:00.000Z");
  });

  it("reads a zip with the chat inside", () => {
    const zip = zipSync({ "WhatsApp Chat with Lot.txt": strToU8(chat), "IMG-1.jpg": new Uint8Array([1, 2, 3]) });
    expect(ingest(zip, "chat.zip").chat.messages).toHaveLength(4);
  });
});

describe("Slack", () => {
  const messages = [
    { type: "message", subtype: "channel_join", user: "U1", user_profile: { real_name: "Ada Lovelace" }, text: "<@U1> has joined the channel", ts: "1772000000.000100" },
    { type: "message", user: "U1", user_profile: { real_name: "Ada Lovelace" }, text: "Hello <@U2>, see <https://example.com|this>", ts: "1772000100.000100", thread_ts: "1772000100.000100", reactions: [{ name: "joy", count: 3 }] },
    { type: "message", user: "U2", user_profile: { real_name: "Bo Stone" }, text: "Nice", ts: "1772000200.000100", thread_ts: "1772000100.000100", files: [{ name: "a.gif", mimetype: "image/gif" }], edited: { ts: "1" } },
    { type: "message", subtype: "channel_leave", user: "U3", user_profile: { real_name: "Cy Pike" }, text: "<@U3> was removed from #general by <@U1>", ts: "1772000300.000100" },
  ];

  it("reads a channel export with threads, reactions and removals", () => {
    const { chat, removed } = ingest(bytes(JSON.stringify(messages)), "general.json");
    expect(chat.source).toBe("slack");
    expect(chat.messages).toHaveLength(2);
    expect(chat.messages[0]).toMatchObject({ author: "Ada", text: "Hello @Bo, see https://example.com", reactions: [{ emoji: "😂", count: 3 }] });
    expect(chat.messages[1]).toMatchObject({ author: "Bo", replyTo: "m1", edited: true, media: [{ type: "gif", name: "a.gif" }] });
    expect(removed).toEqual(["Cy"]);
  });

  it("reads a workspace zip", () => {
    const zip = zipSync({
      "users.json": strToU8(JSON.stringify([{ id: "U1", real_name: "Ada Lovelace" }, { id: "U2", real_name: "Bo Stone" }])),
      "general/2026-02-25.json": strToU8(JSON.stringify(messages.slice(1, 3).map(({ user_profile: _p, ...m }) => m))),
    });
    expect(ingest(zip).chat.messages.map((m) => m.author)).toEqual(["Ada", "Bo"]);
  });
});

describe("ingest", () => {
  it("rejects files that aren't a chat", () => {
    expect(() => ingest(bytes("just some notes"), "notes.txt")).toThrow(UnreadableExport);
    expect(() => ingest(bytes('{"a":1}'), "x.json")).toThrow(UnreadableExport);
  });

  it("keeps only this year so far, from 1 January", () => {
    const chat = [
      "13/01/2025, 10:00 - Sam: ancient",
      "31/12/2025, 23:59 - Al: last year, inside 12 months",
      "01/01/2026, 00:00 - Sam: happy new year",
      "14/06/2026, 10:00 - Sam: recent",
      "18/12/2026, 10:00 - Al: also recent",
    ].join("\n");
    const { chat: parsed, period } = ingest(bytes(chat));
    expect(parsed.messages.map((m) => m.text)).toEqual(["happy new year", "recent", "also recent"]);
    expect(period).toMatchObject({ start: "2026-01-01", end: "2026-12-18", full_year: true, label: "your 2026" });
  });

  it("still wraps the year before in early January", () => {
    const chat = ["31/12/2025, 10:00 - Sam: too old", "03/02/2026, 10:00 - Sam: last year", "20/12/2026, 10:00 - Al: last year too", "10/01/2027, 10:00 - Sam: happy new year"].join("\n");
    const { chat: parsed, period } = ingest(bytes(chat));
    expect(parsed.messages.map((m) => m.text)).toEqual(["last year", "last year too"]);
    expect(period).toMatchObject({ start: "2026-02-03", end: "2026-12-20", full_year: true, label: "your 2026" });
    const late = ["20/12/2026, 10:00 - Al: last year", "15/01/2027, 10:00 - Sam: new", "16/01/2027, 10:00 - Al: newer"].join("\n");
    expect(ingest(bytes(late)).chat.messages.map((m) => m.text)).toEqual(["new", "newer"]);
    const gap = ["20/12/2024, 10:00 - Al: long ago", "05/01/2027, 10:00 - Sam: back", "06/01/2027, 10:00 - Al: hi"].join("\n");
    expect(ingest(bytes(gap)).chat.messages.map((m) => m.text)).toEqual(["back", "hi"]);
    const fresh = ["02/01/2027, 10:00 - Sam: new group", "03/01/2027, 10:00 - Al: hello"].join("\n");
    expect(ingest(bytes(fresh)).period).toMatchObject({ start: "2027-01-02", end: "2027-01-03" });
  });

  it("works for any year, and says so far before the year's out", () => {
    const chat = ["20/11/2026, 10:00 - Sam: old", "02/02/2027, 10:00 - Sam: new", "20/05/2027, 10:00 - Al: newer"].join("\n");
    const { chat: parsed, period } = ingest(bytes(chat));
    expect(parsed.messages.map((m) => m.text)).toEqual(["new", "newer"]);
    expect(period).toMatchObject({ start: "2027-02-02", end: "2027-05-20", full_year: false, label: "2027 so far" });
  });
});

describe("first names", () => {
  it("cuts to first names, separates namesakes and hides phone numbers", () => {
    const name = firstNamer(["Sam Jones", "Sam Patel", "Priya Shah", "~ Bo", "+44 7700 900123"]);
    expect(["Sam Jones", "Sam Patel", "Priya Shah", "~ Bo", "+44 7700 900123"].map(name)).toEqual(["Sam J.", "Sam P.", "Priya", "Bo", "Someone 1"]);
  });
});

describe("period labels", () => {
  const d = (s: string) => new Date(`${s}T00:00:00Z`);
  it("only a full year is your year", () => {
    expect(periodFor(d("2026-01-01"), d("2026-12-15"), true).label).toBe("your 2026");
    expect(periodFor(d("2026-01-03"), d("2026-12-15")).label).toBe("your 2026");
    expect(periodFor(d("2026-10-12"), d("2026-12-06")).label).toBe("the last eight weeks");
    expect(periodFor(d("2026-09-02"), d("2026-11-28")).label).toBe("your autumn");
    expect(periodFor(d("2026-03-02"), d("2026-12-01")).label).toBe("the last nine months");
  });
});

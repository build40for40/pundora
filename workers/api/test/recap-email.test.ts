import { exports } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";

const call = (path: string, init?: RequestInit) => exports.default.fetch(`https://wrapsody.lol${path}`, init);

describe("email me the link", async () => {
  const { buildFixtures } = await import("../evals/recap/fixtures/chats.ts");
  const chat = buildFixtures()[3].content;
  const sent: Array<{ headers: Headers; body: Record<string, string> }> = [];
  const mockPostmark = () =>
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (!url.startsWith("https://api.postmarkapp.com/")) throw new Error(`unexpected fetch ${url}`);
      sent.push({ headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
      return Response.json({ ErrorCode: 0 });
    });
  afterEach(() => {
    vi.restoreAllMocks();
    sent.length = 0;
  });

  const upload = (extra: Record<string, string> = {}) => {
    const form = new FormData();
    form.set("file", new File([chat], "chat.txt"), "chat.txt");
    form.set("group_name", "Thursday Five");
    for (const [k, v] of Object.entries(extra)) form.set(k, v);
    return call("/api/v1/recap", { method: "POST", body: form });
  };
  const finished = async (id: string) => {
    for (let i = 0; i < 200; i++) {
      const b = (await (await call(`/api/v1/recap/${id}`)).json()) as { status: string };
      if (b.status !== "working") return b.status;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error("still working");
  };
  const waitForMail = async (n: number) => {
    for (let i = 0; i < 100 && sent.length < n; i++) await new Promise((r) => setTimeout(r, 20));
  };

  it("holds an address given at upload and sends one email with the link when the recap is done", async () => {
    mockPostmark();
    const res = await upload({ email: "sam@example.com" });
    expect(res.status).toBe(202);
    const { id, email } = (await res.json()) as { id: string; email: string };
    // The fake model is quick, so it may already be done by the time the address is held.
    expect(["saved", "sent"]).toContain(email);
    expect(await finished(id)).toBe("done");
    await waitForMail(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.headers.get("x-postmark-server-token")).toBe("test-postmark-token");
    expect(sent[0]!.body).toMatchObject({ To: "sam@example.com", MessageStream: "outbound", Subject: "Thursday Five, wrapped" });
    expect(sent[0]!.body.TextBody).toContain(`https://wrapsody.lol/s/${id}`);
    // The address is forgotten after sending, so a later request can't send it twice.
    const again = await call(`/api/v1/recap/${id}/email`, { method: "POST", body: JSON.stringify({ email: "other@example.com" }) });
    expect(again.status).toBe(200);
    expect(sent).toHaveLength(2);
    expect(sent[1]!.body.To).toBe("other@example.com");
  });

  it("sends straight away when the address arrives after the recap is done", async () => {
    mockPostmark();
    const { id } = (await (await upload()).json()) as { id: string };
    expect(await finished(id)).toBe("done");
    const res = await call(`/api/v1/recap/${id}/email`, { method: "POST", body: JSON.stringify({ email: "sam@example.com" }) });
    expect(await res.json()).toEqual({ email: "sent" });
    expect(sent).toHaveLength(1);
  });

  it("refuses a bad address and an unknown job, and never emails without being asked", async () => {
    mockPostmark();
    const bad = await upload({ email: "not an email" });
    const { id } = (await bad.json()) as { id: string; email: string };
    expect(await finished(id)).toBe("done");
    const r = await call(`/api/v1/recap/${id}/email`, { method: "POST", body: JSON.stringify({ email: "nope" }) });
    expect(r.status).toBe(400);
    const gone = await call(`/api/v1/recap/${"a".repeat(22)}/email`, { method: "POST", body: JSON.stringify({ email: "sam@example.com" }) });
    expect(gone.status).toBe(404);
    expect((await call(`/api/v1/recap/${id}/email`)).status).toBe(405);
    expect(sent).toHaveLength(0);
  });
});

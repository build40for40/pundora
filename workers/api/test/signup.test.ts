import { exports } from "cloudflare:workers";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const post = (body: unknown) =>
  exports.default.fetch("https://wrapsody.lol/api/v1/signup", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("sign up for the next one", () => {
  it("keeps an address once, however many times it is sent", async () => {
    const before = (await env.RECAPS!.list({ prefix: "signups/" })).objects.length;
    expect((await post({ email: "Pat@Example.com" })).status).toBe(200);
    expect((await post({ email: "pat@example.com" })).status).toBe(200);
    const after = await env.RECAPS!.list({ prefix: "signups/" });
    expect(after.objects.length).toBe(before + 1);
    const saved = JSON.parse(await (await env.RECAPS!.get(after.objects[0]!.key))!.text());
    expect(saved.email).toMatch(/@example\.com$/i);
    expect(saved.at).toMatch(/^\d{4}-/);
  });

  it("refuses anything that is not an address", async () => {
    for (const bad of [{ email: "nope" }, { email: 5 }, {}, "not json", { email: "two words" }]) {
      expect((await post(bad)).status).toBe(400);
    }
  });

  it("only takes POST", async () => {
    const res = await exports.default.fetch("https://wrapsody.lol/api/v1/signup");
    expect(res.status).toBe(405);
  });

  it("is never served back from a wrap link", async () => {
    await post({ email: "viewer@example.com" });
    const list = await env.RECAPS!.list({ prefix: "signups/" });
    const id = list.objects[0]!.key.replace("signups/", "").replace(".json", "");
    expect((await exports.default.fetch(`https://wrapsody.lol/api/v1/r/${id}`)).status).toBe(404);
  });
});

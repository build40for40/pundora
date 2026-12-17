import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const call = (path: string, init?: RequestInit) => exports.default.fetch(`https://build40for40.com${path}`, init);

describe("api", () => {
  it("says hi on GET /greeting", async () => {
    const response = await call("/pundora/api/v1/greeting");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: "The Worker says hi" });
  });

  it("only allows GET on /greeting", async () => {
    const response = await call("/pundora/api/v1/greeting", { method: "POST" });
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET");
  });

  it("404s anything else", async () => {
    expect((await call("/pundora/api/v1/nope")).status).toBe(404);
    expect((await call("/pundora")).status).toBe(404);
  });

  it("lets the web version call the recap from another origin", async () => {
    const preflight = await call("/pundora/api/v1/recap", { method: "OPTIONS" });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe("*");
    const status = await call("/pundora/api/v1/recap/AAAAAAAAAAAAAAAAAAAAAA");
    expect(status.status).toBe(404);
    expect(status.headers.get("access-control-allow-origin")).toBe("*");
  });
});

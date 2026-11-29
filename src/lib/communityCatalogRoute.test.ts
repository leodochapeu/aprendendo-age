import { describe, expect, it } from "vitest";

import { handleCatalog } from "../../api/community/handle.js";

function mockRes() {
  const headers = new Map<string, string>();
  return {
    statusCode: 0,
    body: "",
    headers,
    setHeader(name: string, value: string) {
      headers.set(name.toLowerCase(), value);
    },
    end(body?: string) {
      this.body = body ?? "";
    },
  };
}

describe("handleCatalog", () => {
  it("recusa outro método sem cachear o erro", async () => {
    const res = mockRes();
    await handleCatalog({ method: "POST" }, res, "players");
    expect(res.statusCode).toBe(405);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(JSON.parse(res.body)).toEqual({ error: "method_not_allowed" });
  });

  it("responde o catálogo com cache de CDN e tag", async () => {
    const res = mockRes();
    await handleCatalog({ method: "GET" }, res, "clans", async () => [{ id: "1", tag: "CaOK" }]);
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual([{ id: "1", tag: "CaOK" }]);
    expect(res.headers.get("cache-control")).toBe("public, max-age=60, stale-while-revalidate=3600");
    expect(res.headers.get("vercel-cdn-cache-control")).toBe("public, s-maxage=3600, stale-while-revalidate=86400");
    expect(res.headers.get("vercel-cache-tag")).toBe("community, community-clans");
  });

  it("não guarda resposta quando o Supabase não está configurado", async () => {
    const res = mockRes();
    const { CatalogConfigError } = await import("../../api/community/load.js");
    await handleCatalog({ method: "GET" }, res, "players", async () => {
      throw new CatalogConfigError();
    });
    expect(res.statusCode).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});

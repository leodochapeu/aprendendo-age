import { describe, expect, it } from "vitest";

import { tagsForCatalog, tagsForTable } from "../../api/community/purgeTags.js";
import { handleRevalidate } from "../../api/community/revalidate.js";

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

describe("tags de purge", () => {
  it("mapeia catálogo e tabela para a tag da CDN", () => {
    expect(tagsForCatalog("notifications")).toEqual(["community-notifications"]);
    expect(tagsForCatalog("channels")).toEqual(["community-channels", "community-players"]);
    expect(tagsForTable("profiles")).toEqual(["community-players"]);
    expect(tagsForTable("site_notifications")).toEqual(["community-notifications"]);
    expect(tagsForCatalog("nope")).toBeNull();
  });
});

describe("handleRevalidate", () => {
  it("recusa quem não está autenticado", async () => {
    const res = mockRes();
    await handleRevalidate({ method: "POST", headers: {}, body: { catalog: "players" } }, res);
    expect(res.statusCode).toBe(401);
  });

  it("apaga a tag do catálogo quando a sessão é aceita", async () => {
    const res = mockRes();
    const purged: string[][] = [];
    await handleRevalidate(
      { method: "POST", headers: {}, body: { catalog: "videos" } },
      res,
      {
        authorize: async () => true,
        purge: async (tags) => {
          purged.push([...tags]);
          return { purged: true };
        },
      },
    );
    expect(res.statusCode).toBe(200);
    expect(purged).toEqual([["community-videos"]]);
    expect(JSON.parse(res.body)).toEqual({ ok: true, purged: true });
  });

  it("não aceita tabela sem o segredo do webhook", async () => {
    const res = mockRes();
    await handleRevalidate(
      { method: "POST", headers: {}, body: { table: "profiles" } },
      res,
      { authorize: async () => true, purge: async () => ({ purged: true }) },
    );
    expect(res.statusCode).toBe(401);
  });
});

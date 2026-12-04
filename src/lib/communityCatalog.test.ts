import { afterEach, describe, expect, it, vi } from "vitest";

import { readCommunityCatalog } from "@/lib/communityCatalog";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("readCommunityCatalog", () => {
  it("devolve o array quando a rota responde JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify([{ id: "1" }]), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
      ),
    );

    await expect(readCommunityCatalog("/api/community/players")).resolves.toEqual([{ id: "1" }]);
  });

  it("ignora HTML e erro HTTP para o caller cair no Supabase", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<!doctype html>", { status: 200, headers: { "content-type": "text/html" } })),
    );
    await expect(readCommunityCatalog("/api/community/clans")).resolves.toBeNull();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 500, headers: { "content-type": "application/json" } })),
    );
    await expect(readCommunityCatalog("/api/community/videos")).resolves.toBeNull();
  });
});

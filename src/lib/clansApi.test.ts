import { describe, expect, it } from "vitest";

import type { Clan } from "@/data/clans";
import { selectClansForOrigin } from "@/lib/clansApi";

function clan(tag: string, origin: string | null): Clan {
  return { id: tag, name: tag, tag, logoPath: null, origin };
}

describe("selectClansForOrigin", () => {
  const clans = [clan("BR1", "br"), clan("PT1", "pt"), clan("XX", null)];

  it("filtra pelo país quando a coluna origin existe", () => {
    expect(selectClansForOrigin(clans, true, "br").map((item) => item.tag)).toEqual(["BR1"]);
  });

  it("devolve a lista inteira quando o banco ainda não tem a coluna origin", () => {
    expect(selectClansForOrigin(clans, false, "br")).toEqual(clans);
  });

  it("devolve a lista inteira sem filtro", () => {
    expect(selectClansForOrigin(clans, true)).toEqual(clans);
  });
});

import { describe, expect, it } from "vitest";

import { championshipDayKey, formatChampionshipDateTime } from "./championshipTime";

describe("horário de Brasília da partida", () => {
  it("mostra 19:00 quando o instante gravado é 22:00 UTC", () => {
    const iso = "2026-11-28T22:00:00.000Z";
    expect(championshipDayKey(iso)).toBe("2026-11-28");
    expect(formatChampionshipDateTime(iso, "pt-BR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })).toBe("19:00");
  });

  it("mantém no dia 28 uma partida às 22:00 de Brasília (01:00 UTC do dia seguinte)", () => {
    expect(championshipDayKey("2026-11-29T01:00:00.000Z")).toBe("2026-11-28");
  });
});

/** Live enquanto a data existe e a série não fechou. Check quando o placar decide a série ou ela foi encerrada. */
export function matchCardMark(
  fixture: {
    scheduledAt: string | null;
    status: string;
    scoreA: number;
    scoreB: number;
    seriesLength: number | null;
  } | null,
  seriesLength: number,
): "live" | "done" | null {
  if (!fixture || fixture.status === "cancelled") return null;
  const length = fixture.seriesLength ?? seriesLength;
  const needed = Math.ceil(Math.max(length, 1) / 2);
  const decided = fixture.status === "finished" || Math.max(fixture.scoreA, fixture.scoreB) >= needed;
  if (decided && (fixture.status === "finished" || fixture.scoreA > 0 || fixture.scoreB > 0)) return "done";
  if (fixture.scheduledAt) return "live";
  return null;
}

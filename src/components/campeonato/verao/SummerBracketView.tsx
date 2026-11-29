import { useEffect, useMemo, useRef, useState } from "react";

import { EpicMatchCard } from "@/components/campeonato/EpicMatchCard";
import { PlayerAvatarMark } from "@/components/jogadores/PlayerAvatarMark";
import { SUMMER_MATCHES, SUMMER_ROUNDS, type SummerMatch } from "@/components/campeonato/verao/bracket";
import { SUMMER_STAGE_NAME, summerSlotIndexes } from "@/components/campeonato/verao/fixtures";
import { SUMMER_PHASES, summerPhaseById, type SummerPhaseId } from "@/components/campeonato/verao/phases";
import { SUMMER_DRAW, linkSummerDraw } from "@/components/campeonato/verao/draw";
import { matchCardMark } from "@/components/campeonato/verao/matchCardMark";
import { ModalApp } from "@/components/ui/ModalApp";
import { useTranslation } from "@/hooks/useTranslation";
import type { Locale } from "@/i18n/types";
import { formatChampionshipDateTime } from "@/lib/championshipTime";
import {
  fixtureAgendaLinks,
  gameLaunchLink,
  type ChampionshipDetail,
  type ChampionshipFixture,
  type ChampionshipLink,
  type ChampionshipPlayer,
} from "@/lib/championshipsApi";
import { fetchAomRacePlayersByIds } from "@/lib/playersApi";
import { cn } from "@/lib/cn";

const CARD_W = 200;
const CARD_H = 68;
const COL_GAP = 64;
const ROW_UNIT = 36;
const HEADER_H = 64;
const MIN_ROW = 5;
const PAD = 20;

type Seat = {
  name: string;
  logoUrl: string;
  hint: string;
  waiting: boolean;
  phase: SummerPhaseId;
  result: "win" | "loss" | null;
};

function seriesLabel(length: number | null | undefined) {
  if (length === 1) return "MD1";
  if (length === 3) return "MD3";
  if (length === 5) return "MD5";
  if (length === 7) return "MD7";
  return null;
}

function fixtureHasRevealableResult(fixture: ChampionshipFixture | null) {
  if (!fixture) return false;
  return fixture.status === "finished" || fixture.scoreA > 0 || fixture.scoreB > 0 || fixture.games.length > 0;
}

function cardOrigin(match: SummerMatch) {
  return {
    x: PAD + match.round * (CARD_W + COL_GAP),
    y: PAD + HEADER_H + (match.row - MIN_ROW) * ROW_UNIT,
  };
}

function slotAnchor(match: SummerMatch, side: "a" | "b") {
  const origin = cardOrigin(match);
  return {
    x: origin.x,
    y: origin.y + (side === "a" ? CARD_H * 0.3 : CARD_H * 0.74),
  };
}

function phaseOfSeed(code: string): SummerPhaseId {
  const letter = code.charAt(0);
  if (letter === "F" || letter === "E") return "green";
  if (letter === "A") return "red";
  return "yellow";
}

function withResult(seat: Seat, won: boolean | null): Seat {
  if (won == null) return seat;
  return { ...seat, result: won ? "win" : "loss" };
}

export function SummerBracketView({
  camp,
  revealedAll,
  revealedIds,
}: {
  camp: ChampionshipDetail;
  revealedAll: boolean;
  revealedIds: string[];
}) {
  const { t, locale } = useTranslation();
  const roundTitle = (index: number) => {
    const round = SUMMER_ROUNDS[index];
    return round ? t(`pages.championship.summer.rounds.${round.key}`) : "";
  };
  const boardRef = useRef<HTMLDivElement>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [openRounds, setOpenRounds] = useState<Set<number>>(() => new Set());
  const [ratings, setRatings] = useState<Map<string, number>>(new Map());
  const profileKey = camp.players.map((player) => player.profileId).join("|");

  useEffect(() => {
    let cancelled = false;
    void fetchAomRacePlayersByIds(profileKey.split("|").filter(Boolean)).then((rows) => {
      if (cancelled) return;
      setRatings(new Map(rows.map((player) => [player.id, player.rr])));
    }).catch(() => {
      if (!cancelled) setRatings(new Map());
    });
    return () => {
      cancelled = true;
    };
  }, [profileKey]);
  const byId = useMemo(() => new Map(SUMMER_MATCHES.map((match) => [match.id, match])), []);
  const slotOf = useMemo(() => summerSlotIndexes(), []);
  const stage = camp.stages.find((item) => item.name === SUMMER_STAGE_NAME) ?? null;
  const seriesLength = stage?.seriesLength ?? camp.stages[0]?.seriesLength ?? 3;
  const playerById = useMemo(() => new Map(camp.players.map((player) => [player.id, player])), [camp.players]);
  const byCode = useMemo(() => {
    const linked = linkSummerDraw(
      camp.players.map((player) => ({
        id: player.id,
        name: player.name,
        rating: ratings.get(player.profileId) ?? null,
      })),
    );
    const map = new Map<string, ChampionshipPlayer>();
    for (const slot of linked) {
      if (!slot.player) continue;
      const entry = playerById.get(slot.player.id);
      if (entry) map.set(slot.code, entry);
    }
    return map;
  }, [camp.players, playerById, ratings]);
  const fixtureByKey = useMemo(() => {
    const map = new Map<string, ChampionshipFixture>();
    for (const fixture of camp.fixtures) {
      if (stage && fixture.stageId !== stage.id) continue;
      if (fixture.roundIndex == null || fixture.slotIndex == null) continue;
      map.set(`${fixture.roundIndex}:${fixture.slotIndex}`, fixture);
    }
    return map;
  }, [camp.fixtures, stage]);

  function fixtureOf(match: SummerMatch) {
    const slot = slotOf.get(match.id);
    if (slot == null) return null;
    return fixtureByKey.get(`${match.round}:${slot}`) ?? null;
  }

  function resultsOpen(match: SummerMatch) {
    if (revealedAll || openRounds.has(match.round)) return true;
    const fixture = fixtureOf(match);
    return Boolean(fixture && revealedIds.includes(fixture.id));
  }

  function toggleRound(index: number) {
    setOpenRounds((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function decidedSide(match: SummerMatch): "A" | "B" | null {
    const fixture = fixtureOf(match);
    if (!fixture || fixture.scoreA === fixture.scoreB) return null;
    const side = fixture.scoreA > fixture.scoreB ? "A" : "B";
    if (fixture.status === "finished") return side;
    const length = fixture.seriesLength ?? seriesLength;
    const needed = Math.ceil(length / 2);
    return Math.max(fixture.scoreA, fixture.scoreB) >= needed ? side : null;
  }

  function playerOfSide(match: SummerMatch, side: "a" | "b") {
    const fixture = fixtureOf(match);
    const entryId = side === "a" ? fixture?.playerAId : fixture?.playerBId;
    const fromFixture = entryId ? playerById.get(entryId) : null;
    if (fromFixture) return fromFixture;
    const slot = match[side];
    if (slot.kind !== "seed") return null;
    return byCode.get(slot.code) ?? null;
  }

  function seedSeat(code: string): Seat {
    const drawn = SUMMER_DRAW[code]?.trim() || null;
    const phase = phaseOfSeed(code);
    if (!drawn) return { name: code, logoUrl: "", hint: "", waiting: true, phase, result: null };
    const entry = byCode.get(code);
    return {
      name: entry?.name ?? drawn,
      logoUrl: entry?.logoUrl ?? "",
      hint: code,
      waiting: !entry,
      phase,
      result: null,
    };
  }

  function placeholderSeat(match: SummerMatch, side: "a" | "b"): Seat {
    const slot = match[side];
    if (slot.kind === "seed") return seedSeat(slot.code);
    const source = byId.get(slot.of);
    return {
      name: t(slot.kind === "winner" ? "pages.championship.summer.winner" : "pages.championship.summer.loser"),
      logoUrl: "",
      hint: source ? roundTitle(source.round) : "",
      waiting: true,
      phase: SUMMER_ROUNDS[source?.round ?? match.round].phase,
      result: null,
    };
  }

  function advancedPlayer(source: SummerMatch, kind: "winner" | "loser") {
    const decided = decidedSide(source);
    if (!decided) return null;
    const take = kind === "winner" ? decided : decided === "A" ? "B" : "A";
    return playerOfSide(source, take === "A" ? "a" : "b");
  }

  function seatOf(match: SummerMatch, side: "a" | "b"): Seat {
    const slot = match[side];
    if (slot.kind === "seed") return seedSeat(slot.code);
    const source = byId.get(slot.of);
    if (!source || !resultsOpen(source)) return placeholderSeat(match, side);
    const player = advancedPlayer(source, slot.kind);
    if (!player) return placeholderSeat(match, side);
    return {
      name: player.name,
      logoUrl: player.logoUrl,
      hint: "",
      waiting: false,
      phase: SUMMER_ROUNDS[match.round].phase,
      result: null,
    };
  }

  const maxRow = Math.max(...SUMMER_MATCHES.map((match) => match.row));
  const width = PAD * 2 + SUMMER_ROUNDS.length * CARD_W + (SUMMER_ROUNDS.length - 1) * COL_GAP;
  const height = PAD * 2 + HEADER_H + (maxRow - MIN_ROW) * ROW_UNIT + CARD_H;
  const md = seriesLabel(seriesLength);
  const openMatch = openId ? byId.get(openId) ?? null : null;
  const openFixture = openMatch ? fixtureOf(openMatch) : null;

  function jump(phase: SummerPhaseId) {
    const board = boardRef.current;
    const round = SUMMER_ROUNDS.findIndex((item) => item.phase === phase);
    const node = board?.querySelector<HTMLElement>(`[data-round="${round}"]`);
    if (!board || !node) return;
    board.scrollTo({ left: Math.max(0, node.offsetLeft - 28), behavior: "smooth" });
  }

  function edge(match: SummerMatch, side: "a" | "b") {
    const slot = match[side];
    if (slot.kind === "seed") return null;
    const source = byId.get(slot.of);
    if (!source) return null;
    const from = cardOrigin(source);
    const to = slotAnchor(match, side);
    const x1 = from.x + CARD_W;
    const y1 = from.y + CARD_H / 2;
    const x2 = to.x;
    const y2 = to.y;
    const mid = (x1 + x2) / 2;
    const phase = summerPhaseById(SUMMER_ROUNDS[source.round].phase);
    return {
      id: `${match.id}-${side}`,
      d: `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`,
      color: phase.accent,
      dashed: slot.kind === "loser",
    };
  }

  const edges = SUMMER_MATCHES.flatMap((match) => [edge(match, "a"), edge(match, "b")].filter((item) => item != null));
  const bands = SUMMER_PHASES.map((phase) => {
    const indexes = SUMMER_ROUNDS.map((round, index) => (round.phase === phase.id ? index : -1)).filter((index) => index >= 0);
    const start = Math.min(...indexes);
    const end = Math.max(...indexes);
    return {
      phase,
      start,
      x: PAD + start * (CARD_W + COL_GAP) - 12,
      width: (end - start + 1) * CARD_W + (end - start) * COL_GAP + 24,
    };
  });

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-2xl text-amber-50">{t("pages.championship.summer.bracketTitle")}</h2>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">{t("pages.championship.summer.bracketLead")}</p>
        </div>
        {md ? (
          <span className="rounded-md border border-amber-300/40 bg-amber-400/15 px-2 py-1 text-[11px] font-bold tracking-wider text-amber-100">
            {md}
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t("pages.championship.summer.jump")}>
        {SUMMER_PHASES.map((phase) => (
          <button
            key={phase.id}
            type="button"
            onClick={() => jump(phase.id)}
            className="rounded-full border px-3 py-1 text-xs font-semibold tracking-wide"
            style={{ borderColor: phase.accent, color: phase.ink, background: phase.wash }}
          >
            {t(`pages.championship.summer.phase.${phase.id}`)}
          </button>
        ))}
      </div>
      <div ref={boardRef} className="flow-space-board">
        <div className="flow-space-board__stars" />
        <div className="relative" style={{ width, height }}>
          {bands.map((band) => (
            <div
              key={band.phase.id}
              data-round={band.start}
              className="absolute top-3 bottom-3 rounded-2xl"
              style={{
                left: band.x,
                width: band.width,
                background: band.phase.wash,
                boxShadow: `inset 0 0 0 1px ${band.phase.accent}55`,
              }}
            />
          ))}
          <svg className="pointer-events-none absolute inset-0" width={width} height={height}>
            {edges.map((item) => (
              <path
                key={item.id}
                d={item.d}
                fill="none"
                stroke={item.color}
                strokeWidth={item.dashed ? 1.4 : 1.8}
                strokeDasharray={item.dashed ? "5 6" : undefined}
                strokeLinecap="round"
                opacity={0.85}
              />
            ))}
          </svg>
          {SUMMER_ROUNDS.map((round, index) => {
            const phase = summerPhaseById(round.phase);
            const name = roundTitle(index);
            const open = revealedAll || openRounds.has(index);
            const showEye = round.key !== "potF" || SUMMER_MATCHES.some((item) => item.round === index && fixtureHasRevealableResult(fixtureOf(item)));
            return (
              <div
                key={`${round.name}-${index}`}
                className="absolute flex flex-col items-center gap-1"
                style={{
                  left: PAD + index * (CARD_W + COL_GAP),
                  top: PAD,
                  width: CARD_W,
                }}
              >
                <p
                  className="w-full text-center text-[11px] font-semibold tracking-[0.22em] uppercase"
                  style={{ color: phase.accent }}
                >
                  {name}
                </p>
                {showEye ? (
                  <button
                    type="button"
                    aria-pressed={open}
                    aria-label={t(open ? "pages.championship.summer.hideColumn" : "pages.championship.summer.revealColumn", { name })}
                    title={t(open ? "pages.championship.summer.hideColumn" : "pages.championship.summer.revealColumn", { name })}
                    onClick={() => toggleRound(index)}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full border transition hover:brightness-125"
                    style={{
                      borderColor: open ? phase.accent : `${phase.accent}66`,
                      color: phase.ink,
                      background: open ? phase.wash : "rgba(0,0,0,0.35)",
                    }}
                  >
                    <ColumnEye off={!open} />
                  </button>
                ) : (
                  <span className="h-6" aria-hidden />
                )}
              </div>
            );
          })}
          {SUMMER_MATCHES.map((match) => {
            const origin = cardOrigin(match);
            const phase = summerPhaseById(SUMMER_ROUNDS[match.round].phase);
            const decided = resultsOpen(match) ? decidedSide(match) : null;
            const seatA = withResult(seatOf(match, "a"), decided == null ? null : decided === "A");
            const seatB = withResult(seatOf(match, "b"), decided == null ? null : decided === "B");
            const label = match.badge === "third" ? t("pages.championship.summer.third") : match.badge === "final" ? t("pages.championship.summer.final") : roundTitle(match.round);
            const mark = matchCardMark(fixtureOf(match), seriesLength);
            const markLabel = mark === "done" ? t("pages.championship.summer.seriesDone") : mark === "live" ? t("pages.championship.summer.marked") : "";
            const cardClass = cn(
              "relative flex h-full w-full cursor-pointer flex-col overflow-visible rounded-lg border bg-zinc-950/92 text-left shadow-[0_10px_24px_rgba(0,0,0,0.45)] transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70",
            );
            return (
              <div key={match.id} className="absolute z-10 hover:z-30" style={{ left: origin.x, top: origin.y, width: CARD_W, height: CARD_H }}>
                {match.badge ? (
                  <span
                    className="absolute -top-4 left-0 rounded px-1.5 py-0.5 text-[8px] font-bold tracking-wider uppercase"
                    style={{ background: phase.accent, color: "#1a0a0a" }}
                  >
                    {match.badge === "final" ? t("pages.championship.summer.final") : t("pages.championship.summer.third")}
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => setOpenId(match.id)}
                  aria-label={markLabel ? `${label}. ${markLabel}` : label}
                  className={cardClass}
                  style={{ borderColor: `${phase.accent}99` }}
                >
                  <span className="overflow-hidden rounded-[inherit]">
                    <SeatLine seat={seatA} reserve={mark != null} />
                    <SeatLine seat={seatB} reserve={mark != null} />
                  </span>
                  {mark ? <MatchStatusMark kind={mark} label={markLabel} /> : null}
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <MatchModal
        camp={camp}
        match={openMatch}
        fixture={openFixture}
        seatA={openMatch ? seatOf(openMatch, "a") : null}
        seatB={openMatch ? seatOf(openMatch, "b") : null}
        showResult={openMatch ? resultsOpen(openMatch) : false}
        locale={locale}
        seriesLength={seriesLength}
        onClose={() => setOpenId(null)}
      />
    </section>
  );
}

function ColumnEye({ off }: { off?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      {off ? (
        <>
          <path d="M3 3l18 18" />
          <path d="M10.6 6.2A10.6 10.6 0 0 1 12 6c5.5 0 9.2 4.2 10 6-.3.7-1 1.8-2 2.9" />
          <path d="M6.1 6.7C4 8.1 2.6 10.2 2 12c.8 1.8 4.5 6 10 6 1.5 0 2.9-.3 4.1-.9" />
          <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
        </>
      ) : (
        <>
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
    </svg>
  );
}

function LiveGlyph() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3 w-3">
      <circle cx="8" cy="11.4" r="1.35" fill="currentColor" />
      <path d="M5.15 8.35a3.7 3.7 0 0 1 5.7 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M3.05 6.05a6.6 6.6 0 0 1 9.9 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function CheckGlyph() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3.4 8.2 6.3 11.1 12.6 4.8" />
    </svg>
  );
}

function MatchStatusMark({ kind, label }: { kind: "live" | "done"; label: string }) {
  const live = kind === "live";
  return (
    <span className="group/mark absolute top-1/2 right-1 z-20 -translate-y-1/2">
      <span
        className={cn(
          "flex h-[18px] w-[18px] items-center justify-center rounded-full text-white ring-2 ring-zinc-950",
          live ? "bg-red-600" : "bg-emerald-500",
        )}
      >
        {live ? <LiveGlyph /> : <CheckGlyph />}
      </span>
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full right-0 z-30 mb-2 origin-bottom-right translate-y-1 scale-95 whitespace-nowrap rounded-lg border border-zinc-700/80 bg-zinc-950/95 px-2.5 py-1.5 text-xs font-normal text-zinc-200 opacity-0 shadow-xl shadow-black/40 transition duration-200 ease-out group-hover/mark:translate-y-0 group-hover/mark:scale-100 group-hover/mark:opacity-100"
      >
        {label}
      </span>
    </span>
  );
}

function SeatLine({ seat, reserve = false }: { seat: Seat; reserve?: boolean }) {
  const phase = summerPhaseById(seat.phase);
  return (
    <div
      className={cn(
        "flex h-[34px] items-center gap-2 border-b border-white/5 px-2 last:border-b-0",
        reserve && "pr-6",
        seat.waiting && seat.result == null && "bg-black/25",
        seat.result === "win" && "bg-amber-300/15",
        seat.result === "loss" && "opacity-55",
      )}
    >
      <span
        className={cn("h-5 w-5 shrink-0 overflow-hidden rounded-full border", seat.waiting && "border-dashed")}
        style={{ borderColor: phase.accent, background: seat.waiting ? "transparent" : phase.wash }}
      >
        {seat.logoUrl ? <PlayerAvatarMark src={seat.logoUrl} width={20} height={20} /> : null}
      </span>
      <span className="min-w-0 flex-1 truncate text-xs font-semibold" style={{ color: seat.waiting ? "#e4e4e7" : phase.ink }}>
        {seat.name}
      </span>
      {seat.result === "win" ? <span className="shrink-0 text-[10px] font-bold text-amber-200">✓</span> : null}
      {seat.hint && seat.result !== "win" ? <span className="shrink-0 text-[9px] tracking-wide text-zinc-500 uppercase">{seat.hint}</span> : null}
    </div>
  );
}

function AgendaStreamLink({ link, fallback }: { link: ChampionshipLink; fallback: string }) {
  const name = link.label.trim();
  const streamName = !name || name.toLowerCase() === "live" ? "" : name;
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noreferrer"
      title={streamName || link.url}
      className="inline-flex max-w-[16rem] items-center gap-1.5 rounded-full border border-amber-400/40 bg-black/40 px-3 py-1 text-sm font-medium text-amber-100 transition hover:bg-amber-950/60"
    >
      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current text-[10px]" aria-hidden>
        ▶
      </span>
      <span className="truncate">{streamName ? `${fallback} · ${streamName}` : fallback}</span>
    </a>
  );
}

function MatchModal({
  camp,
  match,
  fixture,
  seatA,
  seatB,
  showResult,
  locale,
  seriesLength,
  onClose,
}: {
  camp: ChampionshipDetail;
  match: SummerMatch | null;
  fixture: ChampionshipFixture | null;
  seatA: Seat | null;
  seatB: Seat | null;
  showResult: boolean;
  locale: Locale;
  seriesLength: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [peek, setPeek] = useState<boolean | null>(null);
  const matchId = match?.id ?? null;
  useEffect(() => {
    setPeek(null);
  }, [matchId]);
  if (!match || !seatA || !seatB) {
    return <ModalApp open={false} onClose={onClose} title="" />;
  }
  const round = SUMMER_ROUNDS[match.round];
  const roundName = match.badge === "third" ? t("pages.championship.summer.third") : match.badge === "final" ? t("pages.championship.summer.final") : round ? t(`pages.championship.summer.rounds.${round.key}`) : "";
  const revealed = peek ?? showResult;
  const canPeek = fixture != null;
  const whenLabel = fixture?.scheduledAt
    ? formatChampionshipDateTime(fixture.scheduledAt, locale === "en" ? "en-US" : "pt-BR", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : t("pages.championship.summer.unscheduled");
  const md = seriesLabel(fixture?.seriesLength ?? seriesLength);
  const scheduled = Boolean(fixture?.scheduledAt);
  const revealText = revealed ? t("pages.championship.summer.hideResults") : t("pages.championship.summer.revealResults");
  const watchLabel = t("pages.championship.watch");
  const agendaLinks = fixture ? fixtureAgendaLinks(fixture) : [];
  const games = fixture && fixture.games.length > 0 ? fixture.games : [null];

  return (
    <ModalApp
      open
      wide
      onClose={onClose}
      title={`${roundName}${md ? ` · ${md}` : ""}`}
      description={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span
            className={cn(
              "inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold tracking-wide",
              scheduled
                ? "border-sky-300/80 bg-sky-600 text-white"
                : "border-red-300/80 bg-red-600 text-white",
            )}
          >
            {whenLabel}
          </span>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {agendaLinks.map((link) => (
              <AgendaStreamLink key={link.id} link={link} fallback={watchLabel} />
            ))}
            {canPeek ? (
              <button
                type="button"
                aria-pressed={revealed}
                onClick={() => setPeek(!revealed)}
                className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-black/40 py-1 pr-3 pl-1 text-sm font-medium text-amber-100 transition hover:bg-amber-950/60"
              >
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-amber-400/50 bg-black/50">
                  <ColumnEye off={!revealed} />
                </span>
                {revealText}
              </button>
            ) : null}
          </div>
        </div>
      }
    >
      <div className="grid gap-3">
        {games.map((game) => {
          const launch = game && fixture ? gameLaunchLink(game, fixture.links) : null;
          const gameScore =
            revealed && game ? { a: game.winnerSide === "A" ? 1 : 0, b: game.winnerSide === "B" ? 1 : 0 } : null;
          return (
            <div key={game?.id ?? fixture?.id ?? "pending"} className="overflow-hidden rounded-2xl">
              <EpicMatchCard
                locale={locale}
                campLogoUrl={camp.logoUrl}
                playerA={{ name: seatA.name, logoUrl: seatA.logoUrl }}
                playerB={{ name: seatB.name, logoUrl: seatB.logoUrl }}
                scoreA={gameScore ? gameScore.a : revealed && fixture ? fixture.scoreA : null}
                scoreB={gameScore ? gameScore.b : revealed && fixture ? fixture.scoreB : null}
                mapName={game?.mapName ?? ""}
                godA={game?.godA ?? ""}
                godB={game?.godB ?? ""}
                winner={revealed && game ? game.winnerSide : null}
                whenLabel={whenLabel}
                roundLabel={roundName}
                links={revealed && launch ? [launch] : []}
                revealed={revealed}
                revealLabel={t("pages.championship.summer.revealResults")}
                victoryLabel={(name) => t("pages.championship.victory", { name })}
                watchLabel={watchLabel}
              />
            </div>
          );
        })}
      </div>
    </ModalApp>
  );
}

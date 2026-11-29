import {
  DEFAULT_PLAYER_AVATAR_SRC,
  isSteamPlaceholderAvatar,
  steamAvatarLogoPath,
  upgradeSteamStaticAvatarUrl,
} from "@/lib/steamAvatarUrl";
import { createSupabaseClient, createSupabasePublicClient } from "@/lib/supabase/client";
import { getSupabaseEnv } from "@/lib/supabase/env";
import type { Locale } from "@/i18n/types";

export type ChampionshipPhase = "registration" | "ongoing" | "finished";

function entryAlias(value: unknown): string {
  const raw = typeof value === "string" ? value : "";
  const cleaned = raw.replace(/<color\b[^>]*>/gi, "").replace(/<\/color>/gi, "").trim();
  return cleaned || "Jogador";
}

export type ChampionshipCard = {
  id: string;
  slug: string;
  name: string;
  subtitle: string;
  description: string;
  logoUrl: string;
  phase: ChampionshipPhase;
  devMode: boolean;
  /** Quando ligado, a página em inglês usa os campos `*En` preenchidos. */
  translationEnabled: boolean;
  nameEn: string;
  subtitleEn: string;
  descriptionEn: string;
  rulesEn: string;
};

export function localizedChampionshipField(locale: Locale, enabled: boolean, primary: string, english: string) {
  if (locale === "en" && enabled && english.trim()) return english;
  return primary;
}

export type ChampionshipPlayer = {
  id: string;
  profileId: string;
  name: string;
  logoUrl: string;
};

export type ChampionshipGame = {
  id: string;
  winnerSide: "A" | "B";
  mapName: string;
  godA: string;
  godB: string;
  /** Link gravado neste lançamento. Vazio quando a partida não tem vídeo. */
  videoUrl: string;
};

export type ChampionshipLink = {
  id: string;
  label: string;
  url: string;
};

function sameStreamUrl(a: string, b: string) {
  return a.trim() === b.trim();
}

function seriesScore(
  games: Array<{ fixture_id?: unknown; winner_side?: unknown }> | null,
  fixtureId: string,
  side: "A" | "B",
  fallback: number,
) {
  const rows = (games ?? []).filter((game) => game.fixture_id === fixtureId);
  if (rows.length === 0) return fallback;
  return rows.filter((game) => game.winner_side === side).length;
}

/** Link do lançamento desta partida, com o nome salvo no confronto quando existir. */
export function gameLaunchLink(game: ChampionshipGame, links: ChampionshipLink[]): ChampionshipLink | null {
  const url = game.videoUrl.trim();
  if (!url) return null;
  const named = links.find((link) => sameStreamUrl(link.url, url));
  return { id: `${game.id}-video`, label: named?.label?.trim() || "", url };
}

/**
 * Stream cadastrada na agenda do confronto.
 * Links que só existem por causa de um lançamento ficam no card daquela partida.
 * Se a stream da agenda foi reutilizada num lançamento, ela continua aqui (é a mais antiga).
 */
export function fixtureAgendaLinks(fixture: Pick<ChampionshipFixture, "links" | "games">): ChampionshipLink[] {
  const used = new Set(fixture.games.map((game) => game.videoUrl.trim()).filter(Boolean));
  const unused = fixture.links.filter((link) => !used.has(link.url.trim()));
  if (unused.length > 0) return unused;
  const oldest = fixture.links[0];
  return oldest ? [oldest] : [];
}

export type ChampionshipStageFormat = "groups" | "single_elim" | "double_elim" | "custom";
export type ChampionshipFixtureSection = "group" | "winners" | "losers" | "grand_final";
export type ChampionshipFlowNodeType = "match" | "initializer" | "finalizer";

export type ChampionshipFlowNode = {
  id: string;
  type: ChampionshipFlowNodeType;
  fixtureId: string | null;
  entryId: string | null;
  label: string;
  x: number;
  y: number;
  sortIndex: number;
};

export type ChampionshipFlowEdge = {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  toSlot: "A" | "B" | null;
};

export type ChampionshipStage = {
  id: string;
  position: number;
  name: string;
  format: ChampionshipStageFormat;
  seriesLength: 1 | 3 | 5 | 7;
  groupSize: number | null;
  advanceCount: number | null;
  flowNodes: ChampionshipFlowNode[];
  flowEdges: ChampionshipFlowEdge[];
};

export type ChampionshipFixture = {
  id: string;
  roundLabel: string;
  scheduledAt: string | null;
  status: "scheduled" | "finished" | "cancelled";
  playerAId: string | null;
  playerBId: string | null;
  scoreA: number;
  scoreB: number;
  links: ChampionshipLink[];
  games: ChampionshipGame[];
  stageId: string | null;
  section: ChampionshipFixtureSection | null;
  roundIndex: number | null;
  slotIndex: number | null;
  groupIndex: number | null;
  seriesLength: number | null;
  feederA: string | null;
  feederB: string | null;
  isBye: boolean;
  isHidden: boolean;
};

export type PrizePlace = {
  place: number;
  label: string;
  amountCents: number | null;
  sharePercent: number | null;
};

export type ChampionshipDetail = ChampionshipCard & {
  rules: string;
  /** Ids de mapa na ordem da apresentação (`alfheim`, `bluelagoon`). */
  mapPool: string[];
  registrationEnabled: boolean;
  prizeEnabled: boolean;
  prizeMode: "fixed" | "donations";
  prizeNote: string;
  prizeGoalCents: number | null;
  prizeRaisedCents: number | null;
  prizeUpdatedAt: string | null;
  showTabs: {
    about: boolean;
    brackets: boolean;
    roster: boolean;
    table: boolean;
    calendar: boolean;
  };
  showPreviews: {
    about: boolean;
    brackets: boolean;
    roster: boolean;
    table: boolean;
    calendar: boolean;
  };
  /** Mostrar RR Ponderado ao lado do RR atual na lista/apresentação. */
  showWeightedRr: boolean;
  players: ChampionshipPlayer[];
  fixtures: ChampionshipFixture[];
  stages: ChampionshipStage[];
  places: PrizePlace[];
};

const CHAMP_SELECT =
  "id, slug, name, subtitle, description, rules, map_pool, logo_path, phase, public_page, dev_mode, registration_enabled, show_tab_about, show_tab_brackets, show_tab_roster, show_tab_table, show_tab_calendar, show_preview_about, show_preview_brackets, show_preview_roster, show_preview_table, show_preview_calendar, show_weighted_rr, prize_enabled, prize_mode, prize_note, prize_goal_cents, prize_raised_cents, prize_updated_at, translation_enabled, name_en, subtitle_en, description_en, rules_en";

const CHAMP_SELECT_LEGACY =
  "id, slug, name, description, rules, logo_path, phase, public_page, dev_mode, registration_enabled, show_tab_about, show_tab_brackets, show_tab_roster, show_tab_table, show_tab_calendar, prize_enabled, prize_mode, prize_note, prize_goal_cents, prize_raised_cents, prize_updated_at";

export function championshipAssetUrl(path: string | null | undefined) {
  const value = path?.trim() ?? "";
  if (!value) return "";
  if (isSteamPlaceholderAvatar(value) || value.endsWith("/campeonatos/sem_avatar.png")) {
    return DEFAULT_PLAYER_AVATAR_SRC;
  }
  if (/^https?:\/\//i.test(value) || value.startsWith("data:")) return upgradeSteamStaticAvatarUrl(value);
  const env = getSupabaseEnv();
  if (!env) return value;
  return `${env.url.replace(/\/$/, "")}/storage/v1/object/public/${value.replace(/^\//, "")}`;
}

function mapPoolOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const id = item.trim().toLowerCase();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function englishCopy(row: {
  translation_enabled?: unknown;
  name_en?: unknown;
  subtitle_en?: unknown;
  description_en?: unknown;
  rules_en?: unknown;
}) {
  return {
    translationEnabled: row.translation_enabled === true,
    nameEn: typeof row.name_en === "string" ? row.name_en : "",
    subtitleEn: typeof row.subtitle_en === "string" ? row.subtitle_en : "",
    descriptionEn: typeof row.description_en === "string" ? row.description_en : "",
    rulesEn: typeof row.rules_en === "string" ? row.rules_en : "",
  };
}

function phaseOf(value: unknown): ChampionshipPhase {
  if (value === "registration" || value === "finished") return value;
  return "ongoing";
}

/** Linha de `championship_fixtures`, inclusive o select curto usado quando as colunas de chaveamento ainda não existem. */
type ChampionshipFixtureRow = {
  id: unknown;
  round_label: unknown;
  scheduled_at: unknown;
  status: unknown;
  player_a_entry_id: unknown;
  player_b_entry_id: unknown;
  score_a: unknown;
  score_b: unknown;
  stage_id?: unknown;
  section?: unknown;
  round_index?: unknown;
  slot_index?: unknown;
  group_index?: unknown;
  series_length?: unknown;
  feeder_a?: unknown;
  feeder_b?: unknown;
  is_bye?: unknown;
  is_hidden?: unknown;
};

function listedOnAprendendoAge(row: { phase?: unknown; public_page?: unknown; dev_mode?: unknown }, includeDev: boolean) {
  if (row.phase === "draft") return false;
  if (row.dev_mode === true) return includeDev;
  return row.public_page === true;
}

const PUBLIC_LIST_SELECT = "id, slug, name, subtitle, description, logo_path, phase, public_page, dev_mode, translation_enabled, name_en, subtitle_en, description_en, rules_en";
const PUBLIC_LIST_SELECT_LEGACY = "id, slug, name, description, logo_path, phase, public_page, dev_mode";

export async function fetchPublicChampionships(includeDev = false): Promise<ChampionshipCard[]> {
  const supabase = includeDev ? createSupabaseClient() : createSupabasePublicClient();
  if (!supabase) return [];
  const listed = () => {
    const query = supabase.from("championships").select(PUBLIC_LIST_SELECT).eq("status", "approved").neq("phase", "draft").order("name");
    return includeDev
      ? query.or("and(public_page.eq.true,dev_mode.eq.false),dev_mode.eq.true")
      : query.eq("public_page", true).eq("dev_mode", false);
  };
  const first = await listed();
  // O select legado não tem `subtitle`. Os dois resultados não são atribuíveis entre si.
  let raw: unknown = first.data;
  if (first.error) {
    let legacy = supabase.from("championships").select(PUBLIC_LIST_SELECT_LEGACY).eq("status", "approved").neq("phase", "draft").order("name");
    legacy = includeDev
      ? legacy.or("and(public_page.eq.true,dev_mode.eq.false),dev_mode.eq.true")
      : legacy.eq("public_page", true).eq("dev_mode", false);
    const fallback = await legacy;
    if (fallback.error) throw new Error(fallback.error.message);
    raw = fallback.data;
  }
  const data = (Array.isArray(raw) ? raw : []) as Array<{
    id: unknown;
    slug: unknown;
    name: unknown;
    subtitle?: unknown;
    description: unknown;
    logo_path: unknown;
    phase: unknown;
    public_page: unknown;
    dev_mode: unknown;
    translation_enabled?: unknown;
    name_en?: unknown;
    subtitle_en?: unknown;
    description_en?: unknown;
    rules_en?: unknown;
  }>;
  return data
    .filter((row) => listedOnAprendendoAge(row, includeDev) && typeof row.slug === "string" && row.slug)
    .map((row) => ({
      id: row.id as string,
      slug: row.slug as string,
      name: row.name as string,
      subtitle: typeof row.subtitle === "string" ? row.subtitle : "",
      description: (row.description as string) ?? "",
      logoUrl: championshipAssetUrl(row.logo_path as string | null),
      phase: phaseOf(row.phase),
      devMode: row.dev_mode === true,
      ...englishCopy(row),
    }));
}

export async function fetchChampionshipBySlug(slug: string, includeDev = false): Promise<ChampionshipDetail | null> {
  const supabase = includeDev ? createSupabaseClient() : createSupabasePublicClient();
  if (!supabase) return null;
  let query = supabase.from("championships").select(CHAMP_SELECT).eq("slug", slug).eq("status", "approved").neq("phase", "draft");
  query = includeDev ? query.or("and(public_page.eq.true,dev_mode.eq.false),dev_mode.eq.true") : query.eq("public_page", true).eq("dev_mode", false);
  const first = await query.maybeSingle();
  let row = first.data;
  if (first.error) {
    let legacy = supabase.from("championships").select(CHAMP_SELECT_LEGACY).eq("slug", slug).eq("status", "approved").neq("phase", "draft");
    legacy = includeDev
      ? legacy.or("and(public_page.eq.true,dev_mode.eq.false),dev_mode.eq.true")
      : legacy.eq("public_page", true).eq("dev_mode", false);
    const fallback = await legacy.maybeSingle();
    if (fallback.error) throw new Error(fallback.error.message);
    row = fallback.data as typeof first.data;
  }
  if (!row?.slug || !listedOnAprendendoAge(row, includeDev)) return null;

  const id = row.id as string;
  const fixturesFull = await supabase
    .from("championship_fixtures")
    .select(
      "id, round_label, scheduled_at, status, player_a_entry_id, player_b_entry_id, score_a, score_b, stage_id, section, round_index, slot_index, group_index, series_length, feeder_a, feeder_b, is_bye, is_hidden",
    )
    .eq("championship_id", id)
    .order("scheduled_at", { ascending: true });
  const fixturesQuery = fixturesFull.error
    ? await supabase
        .from("championship_fixtures")
        .select("id, round_label, scheduled_at, status, player_a_entry_id, player_b_entry_id, score_a, score_b")
        .eq("championship_id", id)
        .order("scheduled_at", { ascending: true })
    : fixturesFull;

  const [{ data: entries }, { data: places }, stagesResult] = await Promise.all([
    supabase
      .from("championship_entries")
      .select("id, profile_id, display_name, logo_path")
      .eq("championship_id", id)
      .eq("status", "approved")
      .order("display_name"),
    row.prize_enabled
      ? supabase
          .from("championship_prize_places")
          .select("place, label, amount_cents, share_percent")
          .eq("championship_id", id)
          .order("place")
      : Promise.resolve({ data: [] }),
    supabase
      .from("championship_stages")
      .select("id, position, name, format, series_length, group_size, advance_count")
      .eq("championship_id", id)
      .order("position", { ascending: true }),
  ]);
  const fixtures = (fixturesQuery.data ?? []) as ChampionshipFixtureRow[];
  const stages = stagesResult.error ? [] : (stagesResult.data ?? []);
  const stageIds = stages.map((stage) => stage.id as string);

  const fixtureIds = (fixtures ?? []).map((fixture) => fixture.id as string);
  const [{ data: links }, { data: games }, flowNodesResult, flowEdgesResult] = await Promise.all([
    fixtureIds.length
      ? supabase
          .from("championship_fixture_links")
          .select("id, fixture_id, label, url, created_at")
          .in("fixture_id", fixtureIds)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] as Array<{ id: string; fixture_id: string; label: string; url: string }> }),
    fixtureIds.length
      ? supabase
          .from("championship_fixture_games")
          .select("id, fixture_id, winner_side, map_name, god_a, god_b, video_url, played_at")
          .in("fixture_id", fixtureIds)
          .order("played_at", { ascending: true })
      : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
    stageIds.length
      ? supabase
          .from("championship_flow_nodes")
          .select("id, stage_id, node_type, fixture_id, entry_id, label, pos_x, pos_y, sort_index")
          .eq("championship_id", id)
          .in("stage_id", stageIds)
          .order("sort_index", { ascending: true })
      : Promise.resolve({ data: [] as Array<Record<string, unknown>>, error: null }),
    stageIds.length
      ? supabase
          .from("championship_flow_edges")
          .select("id, stage_id, from_node_id, to_node_id, to_slot")
          .eq("championship_id", id)
          .in("stage_id", stageIds)
      : Promise.resolve({ data: [] as Array<Record<string, unknown>>, error: null }),
  ]);
  const flowNodes = flowNodesResult.error ? [] : (flowNodesResult.data ?? []);
  const flowEdges = flowEdgesResult.error ? [] : (flowEdgesResult.data ?? []);

  return {
    id,
    slug: row.slug as string,
    name: row.name as string,
    subtitle: typeof (row as { subtitle?: unknown }).subtitle === "string" ? ((row as { subtitle: string }).subtitle ?? "") : "",
    description: (row.description as string) ?? "",
    rules: (row.rules as string) ?? "",
    ...englishCopy(row as {
      translation_enabled?: unknown;
      name_en?: unknown;
      subtitle_en?: unknown;
      description_en?: unknown;
      rules_en?: unknown;
    }),
    mapPool: mapPoolOf((row as { map_pool?: unknown }).map_pool),
    logoUrl: championshipAssetUrl(row.logo_path as string | null),
    phase: phaseOf(row.phase),
    devMode: row.dev_mode === true,
    registrationEnabled: Boolean(row.registration_enabled),
    showTabs: {
      about: row.show_tab_about !== false,
      brackets: row.show_tab_brackets !== false,
      roster: row.show_tab_roster !== false,
      table: row.show_tab_table !== false,
      calendar: row.show_tab_calendar !== false,
    },
    showPreviews: {
      about: (row as { show_preview_about?: unknown }).show_preview_about !== false,
      brackets: (row as { show_preview_brackets?: unknown }).show_preview_brackets !== false,
      roster: (row as { show_preview_roster?: unknown }).show_preview_roster !== false,
      table: (row as { show_preview_table?: unknown }).show_preview_table !== false,
      calendar: (row as { show_preview_calendar?: unknown }).show_preview_calendar !== false,
    },
    showWeightedRr: (row as { show_weighted_rr?: unknown }).show_weighted_rr === true,
    prizeEnabled: Boolean(row.prize_enabled),
    prizeMode: row.prize_mode === "donations" ? "donations" : "fixed",
    prizeNote: (row.prize_note as string) ?? "",
    prizeGoalCents: typeof row.prize_goal_cents === "number" ? row.prize_goal_cents : null,
    prizeRaisedCents: typeof row.prize_raised_cents === "number" ? row.prize_raised_cents : null,
    prizeUpdatedAt: (row.prize_updated_at as string | null) ?? null,
    players: (entries ?? []).map((entry) => ({
      id: entry.id as string,
      profileId: (entry.profile_id as string) || "",
      name: entryAlias(entry.display_name),
      logoUrl: championshipAssetUrl(entry.logo_path as string | null),
    })),
    fixtures: (fixtures ?? []).map((fixture) => ({
      id: fixture.id as string,
      roundLabel: fixture.round_label as string,
      scheduledAt: (fixture.scheduled_at as string | null) ?? null,
      status: fixture.status === "finished" || fixture.status === "cancelled" ? fixture.status : "scheduled",
      playerAId: (fixture.player_a_entry_id as string | null) ?? null,
      playerBId: (fixture.player_b_entry_id as string | null) ?? null,
      scoreA: seriesScore(games, fixture.id as string, "A", fixture.score_a as number),
      scoreB: seriesScore(games, fixture.id as string, "B", fixture.score_b as number),
      links: (links ?? [])
        .filter((link) => link.fixture_id === fixture.id)
        .map((link) => ({ id: link.id as string, label: (link.label as string) || "Live", url: link.url as string })),
      games: (games ?? [])
        .filter((game) => game.fixture_id === fixture.id)
        .map((game) => ({
          id: game.id as string,
          winnerSide: game.winner_side === "B" ? ("B" as const) : ("A" as const),
          mapName: (game.map_name as string) || "",
          godA: (game.god_a as string) || "",
          godB: (game.god_b as string) || "",
          videoUrl: typeof game.video_url === "string" ? game.video_url.trim() : "",
        })),
      stageId: (fixture.stage_id as string | null) ?? null,
      section:
        fixture.section === "group" ||
        fixture.section === "winners" ||
        fixture.section === "losers" ||
        fixture.section === "grand_final"
          ? fixture.section
          : null,
      roundIndex: typeof fixture.round_index === "number" ? fixture.round_index : null,
      slotIndex: typeof fixture.slot_index === "number" ? fixture.slot_index : null,
      groupIndex: typeof fixture.group_index === "number" ? fixture.group_index : null,
      seriesLength: typeof fixture.series_length === "number" ? fixture.series_length : null,
      feederA: (fixture.feeder_a as string | null) ?? null,
      feederB: (fixture.feeder_b as string | null) ?? null,
      isBye: Boolean(fixture.is_bye),
      isHidden: Boolean(fixture.is_hidden),
    })),
    stages: stages.map((stage) => {
      const format: ChampionshipStageFormat =
        stage.format === "groups" || stage.format === "double_elim" || stage.format === "custom"
          ? stage.format
          : "single_elim";
      return {
        id: stage.id as string,
        position: stage.position as number,
        name: (stage.name as string) || "Fase",
        format,
        seriesLength: (
          stage.series_length === 1 || stage.series_length === 5 || stage.series_length === 7
            ? stage.series_length
            : 3
        ) as 1 | 3 | 5 | 7,
        groupSize: typeof stage.group_size === "number" ? stage.group_size : null,
        advanceCount: typeof stage.advance_count === "number" ? stage.advance_count : null,
        flowNodes: flowNodes
          .filter((node) => node.stage_id === stage.id)
          .map((node) => ({
            id: node.id as string,
            type:
              node.node_type === "initializer" || node.node_type === "finalizer" || node.node_type === "match"
                ? (node.node_type as ChampionshipFlowNodeType)
                : ("match" as const),
            fixtureId: (node.fixture_id as string | null) ?? null,
            entryId: (node.entry_id as string | null) ?? null,
            label: (node.label as string) || "",
            x: Number(node.pos_x) || 0,
            y: Number(node.pos_y) || 0,
            sortIndex: typeof node.sort_index === "number" ? node.sort_index : 0,
          })),
        flowEdges: flowEdges
          .filter((edge) => edge.stage_id === stage.id)
          .map((edge) => ({
            id: edge.id as string,
            fromNodeId: edge.from_node_id as string,
            toNodeId: edge.to_node_id as string,
            toSlot: edge.to_slot === "A" || edge.to_slot === "B" ? edge.to_slot : null,
          })),
      };
    }),
    places: (places ?? []).map((place) => ({
      place: place.place as number,
      label: (place.label as string) || `${place.place}º`,
      amountCents: typeof place.amount_cents === "number" ? place.amount_cents : null,
      sharePercent: place.share_percent != null ? Number(place.share_percent) : null,
    })),
  };
}

export async function fetchMyChampionshipEntry(championshipId: string, profileId: string) {
  const supabase = createSupabaseClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("championship_entries")
    .select("status")
    .eq("championship_id", championshipId)
    .eq("profile_id", profileId)
    .maybeSingle();
  if (data?.status === "pending" || data?.status === "approved" || data?.status === "rejected") return data.status;
  return null;
}

export async function submitChampionshipEntry(input: {
  championshipId: string;
  profileId: string;
  displayName: string;
  logoPath: string | null;
}) {
  const supabase = createSupabaseClient();
  if (!supabase) return { ok: false as const, message: "Supabase não configurado." };
  const { error } = await supabase.from("championship_entries").insert({
    championship_id: input.championshipId,
    profile_id: input.profileId,
    status: "pending",
    display_name: input.displayName || "Jogador",
    logo_path: steamAvatarLogoPath(input.logoPath),
  });
  if (error) return { ok: false as const, message: error.message };
  return { ok: true as const };
}

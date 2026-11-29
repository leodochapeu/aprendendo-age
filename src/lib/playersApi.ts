import { getClanLogoUrl } from "@/lib/clanAssetUrl";
import {
  DEFAULT_PLAYER_AVATAR_SRC,
  isSteamPlaceholderAvatar,
  upgradeSteamStaticAvatarUrl,
} from "@/lib/steamAvatarUrl";
import { clanSlugFromTag } from "@/lib/clanSlug";
import { isRecord, readCommunityCatalog } from "@/lib/communityCatalog";
import { createSupabasePublicClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";

const PLAYERS_CATALOG = "/api/community/players";

export type AomRacePlayer = {
  id: string;
  displayName: string | null;
  aomstatsAlias: string | null;
  logoPath: string | null;
  aomstatsId: string | null;
  aomstatsClan: string | null;
  clanLinkedTag: string | null;
  clanLogoPath: string | null;
  rr: number;
  /** Melhor RR (highest rating) do AoM Stats; null se ainda não sincronizado. */
  rrBest: number | null;
  wins: number | null;
  losses: number | null;
  winRate: string | null;
  rank: string | null;
  snapshotAt: string | null;
  country: string | null;
  /** Links de stream. Vazio quando o perfil não tem canal de YouTube ou Twitch. */
  streams: PlayerStreamLinks;
};

export type PlayerStreamLinks = {
  youtube: string | null;
  twitch: string | null;
};

const STREAM_EMBED =
  "youtube_channel:channels!profiles_youtube_channel_id_fkey(url_link,category),twitch_channel:channels!profiles_twitch_channel_id_fkey(url_link,category)";

const PUBLIC_PLAYER_SELECT =
  `id, display_name, aomstats_alias, logo_path, aomstats_id, aomstats_clan, aomstats_rr, aomstats_rr_best, aomstats_wins, aomstats_losses, aomstats_win_rate, aomstats_rank, aomstats_snapshot_at, country, clans(logo_path, tag), ${STREAM_EMBED}`;

const PUBLIC_PLAYER_SELECT_LEGACY =
  "id, display_name, aomstats_alias, logo_path, aomstats_id, aomstats_clan, aomstats_rr, aomstats_wins, aomstats_losses, aomstats_win_rate, aomstats_rank, aomstats_snapshot_at, country, clans(logo_path, tag)";

async function selectPublicPlayers(
  run: (columns: string) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
): Promise<unknown[]> {
  const first = await run(PUBLIC_PLAYER_SELECT);
  if (!first.error) return first.data ?? [];
  if (/youtube_channel|twitch_channel|profiles_youtube_channel_id_fkey|profiles_twitch_channel_id_fkey/i.test(first.error.message)) {
    const withoutStreams = await run(PUBLIC_PLAYER_SELECT.replace(`, ${STREAM_EMBED}`, ""));
    if (withoutStreams.error) throw new Error(withoutStreams.error.message);
    return withoutStreams.data ?? [];
  }
  if (/aomstats_rr_best/i.test(first.error.message)) {
    const legacy = await run(PUBLIC_PLAYER_SELECT_LEGACY);
    if (legacy.error) throw new Error(legacy.error.message);
    return legacy.data ?? [];
  }
  throw new Error(first.error.message);
}

function playerLogoSrc(path: string | null | undefined): string | null {
  const raw = path?.trim() ?? "";
  if (!raw) return null;
  if (isSteamPlaceholderAvatar(raw)) return DEFAULT_PLAYER_AVATAR_SRC;
  return upgradeSteamStaticAvatarUrl(raw);
}

function mapRow(row: {
  id: string;
  display_name: string | null;
  aomstats_alias: string | null;
  logo_path: string | null;
  aomstats_id: string | null;
  aomstats_clan: string | null;
  aomstats_rr: number | null;
  aomstats_rr_best?: number | null;
  aomstats_wins: number | null;
  aomstats_losses: number | null;
  aomstats_win_rate: string | null;
  aomstats_rank: string | null;
  aomstats_snapshot_at: string | null;
  country?: string | null;
  clans: { logo_path: string | null; tag: string | null } | { logo_path: string | null; tag: string | null }[] | null;
  youtube_channel?: { url_link?: string | null; category?: string | null } | { url_link?: string | null; category?: string | null }[] | null;
  twitch_channel?: { url_link?: string | null; category?: string | null } | { url_link?: string | null; category?: string | null }[] | null;
}): AomRacePlayer | null {
  if (row.aomstats_rr == null || !row.aomstats_id) return null;

  const clanRow = Array.isArray(row.clans) ? (row.clans[0] ?? null) : row.clans;
  const rrBestRaw = row.aomstats_rr_best;

  return {
    id: row.id,
    displayName: row.display_name,
    aomstatsAlias: row.aomstats_alias,
    logoPath: playerLogoSrc(row.logo_path),
    aomstatsId: row.aomstats_id,
    aomstatsClan: row.aomstats_clan?.trim() || null,
    clanLinkedTag: clanRow?.tag?.trim() || null,
    clanLogoPath: clanRow?.logo_path?.trim() || null,
    rr: row.aomstats_rr,
    rrBest: typeof rrBestRaw === "number" && Number.isFinite(rrBestRaw) && rrBestRaw > 0 ? Math.trunc(rrBestRaw) : null,
    wins: row.aomstats_wins,
    losses: row.aomstats_losses,
    winRate: row.aomstats_win_rate,
    rank: row.aomstats_rank,
    snapshotAt: row.aomstats_snapshot_at,
    country: row.country?.trim() || null,
    streams: {
      youtube: streamUrl(row.youtube_channel, "youtube"),
      twitch: streamUrl(row.twitch_channel, "twitch"),
    },
  };
}

function streamUrl(
  value: { url_link?: string | null; category?: string | null } | { url_link?: string | null; category?: string | null }[] | null | undefined,
  category: "youtube" | "twitch",
): string | null {
  const row = Array.isArray(value) ? value[0] : value;
  if (!row || row.category !== category) return null;
  const url = row.url_link?.trim() ?? "";
  return /^https?:\/\//i.test(url) ? url : null;
}

function stripGameColorTags(value: string): string {
  return value
    .replace(/<\/?color\b[^>]*>/gi, "")
    .replace(/<[^>]*color[^>]*>/gi, "")
    .trim();
}

/** Alias do perfil (`display_name`). Sem alias, usa o nick do AoM Stats, já sem tag de cor. */
export function playerDisplayLabel(player: AomRacePlayer): string {
  const alias = stripGameColorTags(player.displayName ?? "");
  const nick = stripGameColorTags(player.aomstatsAlias ?? "");
  return alias || nick || "?";
}

export function playerClanLogoUrl(player: AomRacePlayer): string | undefined {
  return getClanLogoUrl({ logoPath: player.clanLogoPath });
}

/** Sigla do clã para exibição (inclui sigla do AoM Stats mesmo sem cadastro local). */
export function playerClanTag(player: AomRacePlayer): string | null {
  return player.clanLinkedTag ?? player.aomstatsClan;
}

/** Rota da página do clã — só quando o jogador está vinculado a um clã em `public.clans`. */
export function playerClanPagePath(player: AomRacePlayer): string | null {
  const tag = player.clanLinkedTag;
  if (!tag) return null;
  return `/clans/${clanSlugFromTag(tag)}`;
}

/** Rota pública do perfil do jogador (UUID em `profiles.id`). */
export function playerProfilePagePath(profileId: string, locale: "pt" | "en" = "pt"): string {
  return locale === "en" ? `/player/${profileId}` : `/jogador/${profileId}`;
}

function mapPlayerRows(rows: unknown[]): AomRacePlayer[] {
  return rows
    .map((row) => mapRow(row as Parameters<typeof mapRow>[0]))
    .filter((player): player is AomRacePlayer => player != null);
}

/** Jogadores sincronizados vinculados a um clã (`profiles.clan_id`). */
export async function fetchClanPlayers(clanId: string): Promise<AomRacePlayer[]> {
  const rows = await readCommunityCatalog(PLAYERS_CATALOG);
  if (rows) {
    return mapPlayerRows(rows.filter((row) => isRecord(row) && row.clan_id === clanId));
  }

  if (!isSupabaseConfigured()) return [];

  const supabase = createSupabasePublicClient();
  if (!supabase) return [];

  const data = await selectPublicPlayers((columns) =>
    supabase
      .from("profiles")
      .select(columns)
      .eq("clan_id", clanId)
      .not("aomstats_rr", "is", null)
      .not("aomstats_id", "is", null)
      .order("aomstats_rr", { ascending: false }),
  );

  return mapPlayerRows(data);
}

async function fetchAomRacePlayersByIdsFromDatabase(ids: string[]): Promise<AomRacePlayer[]> {
  if (!isSupabaseConfigured() || ids.length === 0) return [];

  const supabase = createSupabasePublicClient();
  if (!supabase) return [];

  const data = await selectPublicPlayers((columns) => supabase.from("profiles").select(columns).in("id", ids));
  return mapPlayerRows(data);
}

/** Snapshots da Corrida AoM para os perfis informados. Quem não tem RR fica de fora. */
export async function fetchAomRacePlayersByIds(ids: string[]): Promise<AomRacePlayer[]> {
  const unique = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  if (unique.length === 0) return [];

  const rows = await readCommunityCatalog(PLAYERS_CATALOG);
  if (!rows) return fetchAomRacePlayersByIdsFromDatabase(unique);

  const byId = new Map(mapPlayerRows(rows).map((player) => [player.id, player]));
  const missing = unique.filter((id) => !byId.has(id));
  if (missing.length > 0) {
    const extra = await fetchAomRacePlayersByIdsFromDatabase(missing);
    for (const player of extra) byId.set(player.id, player);
  }

  return unique.flatMap((id) => {
    const player = byId.get(id);
    return player ? [player] : [];
  });
}

async function fetchAomRacePlayersFromDatabase(): Promise<AomRacePlayer[]> {
  if (!isSupabaseConfigured()) return [];

  const supabase = createSupabasePublicClient();
  if (!supabase) return [];

  const data = await selectPublicPlayers((columns) =>
    supabase
      .from("profiles")
      .select(columns)
      .not("aomstats_rr", "is", null)
      .not("aomstats_id", "is", null)
      .order("aomstats_rr", { ascending: false }),
  );

  return mapPlayerRows(data);
}

/** Lista jogadores com snapshot AoM Stats para a Corrida AoM. */
export async function fetchAomRacePlayers(): Promise<AomRacePlayer[]> {
  const rows = await readCommunityCatalog(PLAYERS_CATALOG);
  if (rows) return mapPlayerRows(rows);
  return fetchAomRacePlayersFromDatabase();
}

/** Perfil público de um jogador sincronizado ao AoM Stats. */
export async function fetchAomRacePlayerById(profileId: string): Promise<AomRacePlayer | null> {
  const rows = await readCommunityCatalog(PLAYERS_CATALOG);
  if (rows) {
    const row = rows.find((item) => isRecord(item) && item.id === profileId);
    if (row) return mapRow(row as Parameters<typeof mapRow>[0]);
  }

  if (!isSupabaseConfigured()) return null;

  const supabase = createSupabasePublicClient();
  if (!supabase) return null;

  const data = await selectPublicPlayers(async (columns) => {
    const res = await supabase
      .from("profiles")
      .select(columns)
      .eq("id", profileId)
      .not("aomstats_rr", "is", null)
      .not("aomstats_id", "is", null)
      .maybeSingle();
    return { data: res.data ? [res.data] : [], error: res.error };
  });

  const row = data[0];
  if (!row) return null;
  return mapRow(row as Parameters<typeof mapRow>[0]);
}

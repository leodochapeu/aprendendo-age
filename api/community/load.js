import { createCatalogClient } from "./supabase.js";

export class CatalogConfigError extends Error {
  constructor() {
    super("supabase_not_configured");
    this.name = "CatalogConfigError";
  }
}

const STREAM_EMBED =
  "youtube_channel:channels!profiles_youtube_channel_id_fkey(url_link,category),twitch_channel:channels!profiles_twitch_channel_id_fkey(url_link,category)";

const PUBLIC_PLAYER_SELECT = `id, clan_id, display_name, aomstats_alias, logo_path, aomstats_id, aomstats_clan, aomstats_rr, aomstats_rr_best, aomstats_wins, aomstats_losses, aomstats_win_rate, aomstats_rank, aomstats_snapshot_at, country, clans(logo_path, tag), ${STREAM_EMBED}`;

const PUBLIC_PLAYER_SELECT_LEGACY =
  "id, clan_id, display_name, aomstats_alias, logo_path, aomstats_id, aomstats_clan, aomstats_rr, aomstats_wins, aomstats_losses, aomstats_win_rate, aomstats_rank, aomstats_snapshot_at, country, clans(logo_path, tag)";

const CLAN_SELECT = "id, name, tag, logo_path, origin";
const CLAN_SELECT_LEGACY = "id, name, tag, logo_path";

const VIDEO_SELECT = `
  id,
  video_url,
  title,
  description,
  thumbnail_url,
  channel_avatar_url,
  channel_name,
  status,
  submitted_by,
  approved_by,
  created_at,
  updated_at,
  community_video_tag_links (
    community_video_tags (
      id,
      slug,
      name,
      color_hex
    )
  )
`;

const CHANNEL_SELECT = "id, name, url_link, category, image_path, clan_id, sort_order";

const NOTIFICATION_COLUMNS = "id, title, description, link_url, image_url, starts_at, expires_at, created_at, highlighted";
const NOTIFICATION_COLUMNS_LEGACY = "id, title, description, link_url, image_url, starts_at, expires_at, created_at";

const QUERY_TIMEOUT_MS = 12_000;

function client() {
  const supabase = createCatalogClient();
  if (!supabase) throw new CatalogConfigError();
  return supabase;
}

function withTimeout(query) {
  return query.abortSignal(AbortSignal.timeout(QUERY_TIMEOUT_MS));
}

/** Jogadores com snapshot AoM Stats, maior RR primeiro. `clan_id` fica na linha para o elenco do clã. */
export async function loadPlayers() {
  const supabase = client();
  const run = (columns) =>
    withTimeout(
      supabase
        .from("profiles")
        .select(columns)
        .not("aomstats_rr", "is", null)
        .not("aomstats_id", "is", null)
        .order("aomstats_rr", { ascending: false }),
    );

  const first = await run(PUBLIC_PLAYER_SELECT);
  if (!first.error) return first.data ?? [];

  const message = first.error.message;
  if (/youtube_channel|twitch_channel|profiles_youtube_channel_id_fkey|profiles_twitch_channel_id_fkey/i.test(message)) {
    const withoutStreams = await run(PUBLIC_PLAYER_SELECT.replace(`, ${STREAM_EMBED}`, ""));
    if (withoutStreams.error) throw new Error(withoutStreams.error.message);
    return withoutStreams.data ?? [];
  }
  if (/aomstats_rr_best/i.test(message)) {
    const legacy = await run(PUBLIC_PLAYER_SELECT_LEGACY);
    if (legacy.error) throw new Error(legacy.error.message);
    return legacy.data ?? [];
  }
  throw new Error(message);
}

/** Todos os clãs, em ordem de nome. Sem a coluna `origin`, devolve o select antigo. */
export async function loadClans() {
  const supabase = client();
  const current = await withTimeout(supabase.from("clans").select(CLAN_SELECT).order("name", { ascending: true }));
  if (!current.error) return current.data ?? [];
  if (!/origin/i.test(current.error.message)) throw new Error(current.error.message);

  const legacy = await withTimeout(supabase.from("clans").select(CLAN_SELECT_LEGACY).order("name", { ascending: true }));
  if (legacy.error) throw new Error(legacy.error.message);
  return legacy.data ?? [];
}

/** Vídeos aprovados, do publicado mais recente no YouTube para o mais antigo. */
export async function loadVideos() {
  const supabase = client();
  const { data, error } = await withTimeout(
    supabase
      .from("community_videos")
      .select(VIDEO_SELECT)
      .eq("status", "approved")
      .order("created_at", { ascending: false }),
  );

  if (error) throw new Error(error.message);
  return data ?? [];
}

function missingHighlightedColumn(error) {
  if (!error) return false;
  return error.code === "42703" || (error.message ?? "").includes("highlighted");
}

/** Avisos públicos. A policy anônima só devolve os que já começaram e ainda não expiraram. */
export async function loadNotifications() {
  const supabase = client();
  const list = (columns) =>
    withTimeout(
      supabase
        .from("site_notifications")
        .select(columns)
        .order("starts_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(1000),
    );

  const current = await list(NOTIFICATION_COLUMNS);
  if (!current.error) return current.data ?? [];
  if (!missingHighlightedColumn(current.error)) throw new Error(current.error.message);

  const legacy = await list(NOTIFICATION_COLUMNS_LEGACY);
  if (legacy.error) throw new Error(legacy.error.message);
  return legacy.data ?? [];
}

/** Cadastro de canais (comunidade e clã). O status ao vivo não entra aqui. */
export async function loadChannels() {
  const supabase = client();
  const { data, error } = await withTimeout(
    supabase
      .from("channels")
      .select(CHANNEL_SELECT)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
  );

  if (error) throw new Error(error.message);
  return data ?? [];
}

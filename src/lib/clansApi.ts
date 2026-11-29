import type { Clan } from "@/data/clans";
import { isRecord, readCommunityCatalog } from "@/lib/communityCatalog";
import { createSupabasePublicClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";

const CLANS_CATALOG = "/api/community/clans";

export type { Clan } from "@/data/clans";

const CLAN_SELECT = "id, name, tag, logo_path, origin";
const CLAN_SELECT_LEGACY = "id, name, tag, logo_path";

function mapRow(row: {
  id: string;
  name: string;
  tag: string;
  logo_path: string | null;
  origin?: string | null;
}): Clan {
  return {
    id: row.id,
    name: row.name,
    tag: row.tag,
    logoPath: row.logo_path,
    origin: row.origin?.trim().toLowerCase() || null,
  };
}

function rowsIncludeOrigin(rows: unknown[]): boolean {
  return rows.some((row) => isRecord(row) && "origin" in row);
}

/**
 * Com coluna `origin`, filtra pelo país. Sem a coluna (resposta legada), devolve a lista inteira.
 */
export function selectClansForOrigin(clans: Clan[], rowsHaveOrigin: boolean, origin?: string): Clan[] {
  const wanted = origin?.trim().toLowerCase() ?? "";
  if (!wanted || !rowsHaveOrigin) return clans;
  return clans.filter((clan) => clan.origin === wanted);
}

async function fetchClanBySlugFromDatabase(slug: string): Promise<Clan | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = createSupabasePublicClient();
  if (!supabase) return null;

  const first = await supabase.from("clans").select(CLAN_SELECT).ilike("tag", slug).maybeSingle();
  const missingOrigin = first.error && /origin/i.test(first.error.message);
  const result = missingOrigin
    ? await supabase.from("clans").select(CLAN_SELECT_LEGACY).ilike("tag", slug).maybeSingle()
    : first;

  if (result.error) throw new Error(result.error.message);
  if (!result.data) return null;

  return mapRow(result.data as Parameters<typeof mapRow>[0]);
}

/** Busca um clã pela sigla na rota (`caok` → tag `CaOK`). */
export async function fetchClanBySlug(slug: string): Promise<Clan | null> {
  const normalized = slug.trim();
  if (!normalized) return null;

  const clans = await fetchClans();
  const found = clans.find((clan) => clan.tag.toLowerCase() === normalized.toLowerCase());
  if (found) return found;
  return fetchClanBySlugFromDatabase(normalized);
}

async function selectClans(
  supabase: NonNullable<ReturnType<typeof createSupabasePublicClient>>,
  columns: string,
  origin?: string,
) {
  let query = supabase.from("clans").select(columns).order("name", { ascending: true });
  if (origin) query = query.eq("origin", origin);
  return query;
}

async function fetchAllClansFromDatabase(options?: { origin?: string }): Promise<Clan[]> {
  if (!isSupabaseConfigured()) return [];

  const supabase = createSupabasePublicClient();
  if (!supabase) return [];

  const filtered = await selectClans(supabase, CLAN_SELECT, options?.origin);
  if (!filtered.error) {
    return (filtered.data ?? []).map((row) => mapRow(row as unknown as Parameters<typeof mapRow>[0]));
  }

  const missingOrigin = /origin/i.test(filtered.error.message);
  if (!missingOrigin) throw new Error(filtered.error.message);

  const legacy = await selectClans(supabase, CLAN_SELECT_LEGACY);
  if (legacy.error) throw new Error(legacy.error.message);
  return (legacy.data ?? []).map((row) => mapRow(row as unknown as Parameters<typeof mapRow>[0]));
}

/**
 * Lista clãs cadastrados no Supabase.
 * `origin` filtra pelo país salvo (ex.: `"br"` no menu público).
 * Sem filtro, devolve todos — o vínculo por sigla precisa enxergar clãs de fora.
 */
export async function fetchClans(options?: { origin?: string }): Promise<Clan[]> {
  const rows = await readCommunityCatalog(CLANS_CATALOG);
  if (rows) {
    const clans = rows.map((row) => mapRow(row as Parameters<typeof mapRow>[0]));
    return selectClansForOrigin(clans, rowsIncludeOrigin(rows), options?.origin);
  }
  return fetchAllClansFromDatabase(options);
}

export function matchClanIdByAomstatsTag(clans: Clan[], tag: string | null | undefined): string | null {
  const normalized = tag?.trim().toUpperCase();
  if (!normalized) return null;
  return clans.find((clan) => clan.tag.trim().toUpperCase() === normalized)?.id ?? null;
}

/** Resolve `clan_id` comparando a sigla do AoM Stats com `public.clans.tag`. */
export async function resolveClanIdByAomstatsTag(tag: string | null | undefined): Promise<string | null> {
  const normalized = tag?.trim();
  if (!normalized) return null;
  const clans = await fetchAllClansFromDatabase();
  return matchClanIdByAomstatsTag(clans, normalized);
}

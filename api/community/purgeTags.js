/** Tag da CDN para cada catálogo público. Clã e canal também aparecem no card do jogador. */
export const CATALOG_PURGE_TAGS = {
  players: ["community-players"],
  clans: ["community-clans", "community-players"],
  videos: ["community-videos"],
  channels: ["community-channels", "community-players"],
  notifications: ["community-notifications"],
};

/** Tabela do Supabase → tags. Usado pelo webhook, que não fala o nome do catálogo. */
export const TABLE_PURGE_TAGS = {
  profiles: ["community-players"],
  clans: ["community-clans", "community-players"],
  community_videos: ["community-videos"],
  community_video_tag_links: ["community-videos"],
  community_video_tags: ["community-videos"],
  channels: ["community-channels", "community-players"],
  site_notifications: ["community-notifications"],
};

export function tagsForCatalog(catalog) {
  const tags = CATALOG_PURGE_TAGS[catalog];
  return tags ? [...tags] : null;
}

export function tagsForTable(table) {
  const tags = TABLE_PURGE_TAGS[table];
  return tags ? [...tags] : null;
}

/** Apaga as entradas da CDN. Fora da Vercel não há CDN; a função só confirma. */
export async function purgeTags(tags) {
  if (!process.env.VERCEL) return { purged: false };
  const { dangerouslyDeleteByTag } = await import("@vercel/functions");
  await dangerouslyDeleteByTag(tags, { revalidationDeadlineSeconds: 15 });
  return { purged: true };
}

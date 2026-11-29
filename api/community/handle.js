import { CatalogConfigError, loadChannels, loadClans, loadNotifications, loadPlayers, loadVideos } from "./load.js";

const LOADERS = {
  players: loadPlayers,
  clans: loadClans,
  videos: loadVideos,
  channels: loadChannels,
  notifications: loadNotifications,
};

export const COMMUNITY_CATALOG_TAGS = {
  players: "community-players",
  clans: "community-clans",
  videos: "community-videos",
  channels: "community-channels",
  notifications: "community-notifications",
};

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

function applyCatalogHeaders(res, catalog) {
  const tag = COMMUNITY_CATALOG_TAGS[catalog];
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=3600");
  res.setHeader("Vercel-CDN-Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.setHeader("Vercel-Cache-Tag", `community, ${tag}`);
  res.setHeader("X-Content-Type-Options", "nosniff");
}

export async function handleCatalog(req, res, catalog, loadOverride) {
  const method = req.method ?? "GET";
  if (method !== "GET" && method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    sendJson(res, 405, { error: "method_not_allowed" });
    return;
  }

  const load = loadOverride ?? LOADERS[catalog];
  if (!load) {
    sendJson(res, 404, { error: "not_found" });
    return;
  }

  try {
    const items = await load();
    applyCatalogHeaders(res, catalog);
    res.statusCode = 200;
    if (method === "HEAD") {
      res.end();
      return;
    }
    res.end(JSON.stringify(items));
  } catch (error) {
    if (error instanceof CatalogConfigError) {
      sendJson(res, 503, { error: "supabase_not_configured" });
      return;
    }
    console.error(`[community-catalog:${catalog}]`, error);
    sendJson(res, 500, { error: "catalog_unavailable" });
  }
}

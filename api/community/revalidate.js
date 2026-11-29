import { timingSafeEqual } from "node:crypto";

import { tagsForCatalog, tagsForTable, purgeTags } from "./purgeTags.js";
import { createClient } from "@supabase/supabase-js";
import { readSupabaseEnv } from "./supabase.js";

const STAFF_ROLES = new Set(["admin", "moderator", "streamer"]);

function header(req, name) {
  const headers = req.headers ?? {};
  const value = headers[name] ?? headers[name.toLowerCase()];
  const raw = Array.isArray(value) ? value[0] : value;
  return String(raw ?? "").trim();
}

function secretOk(req) {
  const expected = process.env.COMMUNITY_CACHE_SECRET?.trim() ?? "";
  const got = header(req, "x-community-cache-secret");
  if (!expected || !got) return false;
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function bearerToken(req) {
  const match = /^Bearer\s+(\S+)$/i.exec(header(req, "authorization"));
  return match?.[1] ?? "";
}

async function roleForToken(token) {
  const env = readSupabaseEnv();
  if (!env || !token) return null;
  const supabase = createClient(env.url, env.anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  const profile = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  if (profile.error) return null;
  return { role: profile.data?.role ?? "guest" };
}

async function readJson(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string" && req.body.trim()) return JSON.parse(req.body);
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function sendJson(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
}

async function authorize(req, catalog) {
  if (secretOk(req)) return true;
  const user = await roleForToken(bearerToken(req));
  if (!user) return false;
  if (catalog === "players") return true;
  return STAFF_ROLES.has(user.role);
}

export async function handleRevalidate(req, res, overrides = {}) {
  if ((req.method ?? "GET") !== "POST") {
    res.setHeader("Allow", "POST");
    sendJson(res, 405, { error: "method_not_allowed" });
    return;
  }

  let body;
  try {
    body = await readJson(req);
  } catch {
    sendJson(res, 400, { error: "invalid_json" });
    return;
  }

  const catalog = typeof body.catalog === "string" ? body.catalog : "";
  const table = typeof body.table === "string" ? body.table : "";
  const tags = catalog ? tagsForCatalog(catalog) : table ? tagsForTable(table) : null;
  if (!tags) {
    sendJson(res, 400, { error: "unknown_catalog" });
    return;
  }

  // Tabela só entra com o segredo do webhook. O navegador manda o catálogo e a sessão.
  const allowed = table && !catalog
    ? secretOk(req)
    : overrides.authorize
      ? await overrides.authorize(req, catalog)
      : await authorize(req, catalog);
  if (!allowed) {
    sendJson(res, 401, { error: "unauthorized" });
    return;
  }

  try {
    const result = await (overrides.purge ?? purgeTags)(tags);
    sendJson(res, 200, { ok: true, ...result });
  } catch (error) {
    console.error("[community-catalog:revalidate]", error);
    sendJson(res, 502, { error: "purge_failed" });
  }
}

export default function handler(req, res) {
  return handleRevalidate(req, res);
}

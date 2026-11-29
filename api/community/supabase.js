import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

/** Preenche o process.env a partir do `.env` local quando o Vite não o fez. Na Vercel as variáveis já vêm do projeto. */
function loadLocalEnv() {
  if (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL) return;
  const envPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.env");
  if (!fs.existsSync(envPath)) return;

  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (process.env[key] !== undefined) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

const SERVER_AUTH = {
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
  lock: async (_name, _acquireTimeout, fn) => fn(),
};

/** Chave anon no servidor: as policies de leitura pública continuam valendo. */
export function readSupabaseEnv() {
  loadLocalEnv();
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim();
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || "").trim();
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export function createCatalogClient() {
  const env = readSupabaseEnv();
  if (!env) return null;
  return createClient(env.url, env.anonKey, {
    auth: SERVER_AUTH,
    accessToken: async () => null,
  });
}

/** Cliente com a sessão de quem gravou, para o purge conferir o papel. */
export function createUserClient(accessToken) {
  const env = readSupabaseEnv();
  if (!env || !accessToken) return null;
  return createClient(env.url, env.anonKey, {
    auth: SERVER_AUTH,
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  });
}

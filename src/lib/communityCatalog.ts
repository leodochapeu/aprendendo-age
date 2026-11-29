import { createSupabaseClient } from "@/lib/supabase/client";

const inflight = new Map<string, Promise<unknown[] | null>>();

export type CommunityCatalog = "players" | "clans" | "videos" | "channels" | "notifications";

async function fetchCatalog(path: string): Promise<unknown[] | null> {
  try {
    const response = await fetch(path, { headers: { Accept: "application/json" } });
    if (!response.ok) return null;
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) return null;
    const body: unknown = await response.json();
    return Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

/**
 * Lê uma rota `/api/community/*`.
 * `null` quando a rota não está disponível (dev sem middleware, HTML do SPA, 5xx):
 * o caller segue na leitura direta do Supabase.
 */
export function readCommunityCatalog(path: string): Promise<unknown[] | null> {
  const pending = inflight.get(path);
  if (pending) return pending;

  const request = fetchCatalog(path).finally(() => {
    inflight.delete(path);
  });
  inflight.set(path, request);
  return request;
}

/** Pede para a CDN soltar a tag desse catálogo. A gravação no banco já aconteceu. */
export async function revalidateCommunityCatalog(catalog: CommunityCatalog): Promise<void> {
  try {
    const supabase = createSupabaseClient();
    const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : null;
    if (!token) return;
    await fetch("/api/community/revalidate", {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ catalog }),
    });
  } catch {
    /* a cópia da CDN segue até expirar */
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

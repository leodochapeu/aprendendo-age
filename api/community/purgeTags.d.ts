export const CATALOG_PURGE_TAGS: Record<string, readonly string[]>;
export const TABLE_PURGE_TAGS: Record<string, readonly string[]>;

export function tagsForCatalog(catalog: string): string[] | null;
export function tagsForTable(table: string): string[] | null;
export function purgeTags(tags: readonly string[]): Promise<{ purged: boolean }>;

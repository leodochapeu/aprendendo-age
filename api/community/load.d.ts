export class CatalogConfigError extends Error {
  constructor();
}

export function loadPlayers(): Promise<unknown[]>;
export function loadClans(): Promise<unknown[]>;
export function loadVideos(): Promise<unknown[]>;
export function loadChannels(): Promise<unknown[]>;
export function loadNotifications(): Promise<unknown[]>;

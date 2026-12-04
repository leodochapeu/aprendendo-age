export function handleRevalidate(
  req: { method?: string; headers?: Record<string, string | string[] | undefined>; body?: unknown },
  res: {
    statusCode: number;
    setHeader(name: string, value: string): void;
    end(body?: string): void;
  },
  overrides?: {
    authorize?: (req: unknown, catalog: string) => Promise<boolean>;
    purge?: (tags: readonly string[]) => Promise<{ purged: boolean }>;
  },
): Promise<void>;

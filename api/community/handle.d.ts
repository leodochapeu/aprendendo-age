export function handleCatalog(
  req: { method?: string },
  res: {
    statusCode: number;
    setHeader(name: string, value: string): void;
    end(body?: string): void;
  },
  catalog: string,
  loadOverride?: () => Promise<unknown[]>,
): Promise<void>;

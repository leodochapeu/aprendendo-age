import { describe, expect, it } from "vitest";

import { notificationPageFromFeed, notificationPreviewFromFeed } from "@/lib/siteNotificationsApi";
import type { SiteNotification } from "@/lib/siteNotifications";

function notice(id: string): SiteNotification {
  return {
    id,
    title: id,
    description: id,
    linkUrl: null,
    imageUrl: null,
    startsAt: "2026-11-01T00:00:00.000Z",
    expiresAt: "2026-12-01T00:00:00.000Z",
    createdAt: "2026-11-01T00:00:00.000Z",
    highlighted: false,
  };
}

describe("notificationPreviewFromFeed", () => {
  it("devolve a lista inteira quando cabe no sino", () => {
    const result = notificationPreviewFromFeed([notice("a"), notice("b")]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.preview.map((item) => item.id)).toEqual(["a", "b"]);
    expect(result.total).toBe(2);
    expect(result.activeIds).toEqual(["a", "b"]);
  });

  it("marca que há mais quando passa de 10", () => {
    const items = Array.from({ length: 12 }, (_, index) => notice(String(index)));
    const result = notificationPreviewFromFeed(items);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.preview).toHaveLength(10);
    expect(result.total).toBe(11);
  });
});

describe("notificationPageFromFeed", () => {
  it("pagina de 15 em 15 a partir do offset", () => {
    const items = Array.from({ length: 16 }, (_, index) => notice(String(index)));
    const first = notificationPageFromFeed(items, 0);
    const second = notificationPageFromFeed(items, 15);
    expect(first.ok && first.items).toHaveLength(15);
    expect(second.ok && second.items.map((item) => item.id)).toEqual(["15"]);
  });
});

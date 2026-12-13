import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { events, intelEntries, mapPois } from "@/db/schema";
import type { MapPoi } from "./mapTypes";

// Only this many of the newest missions show on the map for everyone.
export const RECENT_MISSIONS_ON_MAP = 2;

// Admins get every point (flagged). Everyone else gets points that aren't hidden and aren't for older missions,
// plus the one older mission they asked to see (focusId), for that page load only.
export async function loadMapPois({ isAdmin, focusId = null }: { isAdmin: boolean; focusId?: string | null }): Promise<MapPoi[]> {
  const recent = await db.select({ id: events.id }).from(events).orderBy(desc(events.createdAt)).limit(RECENT_MISSIONS_ON_MAP);
  const recentIds = new Set(recent.map((r) => r.id));
  const rows = await db
    .select({ poi: mapPois, intelName: intelEntries.name, intelSlug: intelEntries.slug, intelHidden: intelEntries.hidden, eventTitle: events.title, eventSlug: events.slug })
    .from(mapPois)
    .leftJoin(intelEntries, eq(mapPois.intelId, intelEntries.id))
    .leftJoin(events, eq(mapPois.eventId, events.id));

  const out: MapPoi[] = [];
  for (const r of rows) {
    const { poi } = r;
    const kind: MapPoi["kind"] = poi.intelId ? "intel" : poi.eventId ? "event" : poi.region ? "region" : "manual";
    const entryHidden = kind === "intel" && !!r.intelHidden;
    const archived = kind === "event" && !!poi.eventId && !recentIds.has(poi.eventId);
    const hiddenForUsers = poi.hidden || entryHidden;
    if (!isAdmin && (hiddenForUsers || (archived && poi.id !== focusId))) continue;
    const href = kind === "intel" && r.intelSlug ? `/intel/${r.intelSlug}` : kind === "event" && r.eventSlug ? `/events/${r.eventSlug}` : null;
    out.push({ id: poi.id, label: poi.label || r.intelName || r.eventTitle || "Unnamed", x: poi.x, y: poi.y, href, kind, size: poi.size === "s" || poi.size === "l" ? poi.size : "m", hidden: poi.hidden, entryHidden, archived });
  }
  return out;
}

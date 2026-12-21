import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { events, intelEntries, mapPois } from "@/db/schema";
import type { MapMission, MapPoi } from "./mapTypes";

// Only this many of the newest missions are listed on map points for everyone.
export const RECENT_MISSIONS_ON_MAP = 2;

// Admins get every point and every mission (older ones flagged). Everyone else gets points that aren't hidden,
// and on them only the recent missions, plus the one older mission they asked to see (focusMissionId) for
// that page load only.
export async function loadMapPois({ isAdmin, focusMissionId = null }: { isAdmin: boolean; focusMissionId?: string | null }): Promise<MapPoi[]> {
  const recent = await db.select({ id: events.id }).from(events).orderBy(desc(events.createdAt)).limit(RECENT_MISSIONS_ON_MAP);
  const recentIds = new Set(recent.map((r) => r.id));

  const located = await db
    .select({ id: events.id, title: events.title, slug: events.slug, poiId: events.locationPoiId })
    .from(events)
    .where(isNotNull(events.locationPoiId))
    .orderBy(desc(events.createdAt));
  const byPoi = new Map<string, MapMission[]>();
  for (const m of located) {
    if (!m.poiId) continue;
    const older = !recentIds.has(m.id);
    if (!isAdmin && older && m.id !== focusMissionId) continue;
    const list = byPoi.get(m.poiId) ?? [];
    list.push({ id: m.id, title: m.title, href: `/events/${m.slug}`, older });
    byPoi.set(m.poiId, list);
  }

  const linked = alias(intelEntries, "linked_intel");
  const rows = await db
    .select({ poi: mapPois, intelName: intelEntries.name, intelSlug: intelEntries.slug, intelHidden: intelEntries.hidden, linkSlug: linked.slug, linkHidden: linked.hidden })
    .from(mapPois)
    .leftJoin(intelEntries, eq(mapPois.intelId, intelEntries.id))
    .leftJoin(linked, eq(mapPois.linkIntelId, linked.id));

  const out: MapPoi[] = [];
  for (const r of rows) {
    const { poi } = r;
    const kind: MapPoi["kind"] = poi.intelId ? "intel" : poi.region ? "region" : "manual";
    const entryHidden = kind === "intel" && !!r.intelHidden;
    if (!isAdmin && (poi.hidden || entryHidden)) continue;
    out.push({
      id: poi.id,
      label: poi.label || r.intelName || "Unnamed",
      x: poi.x,
      y: poi.y,
      href: kind === "intel" && r.intelSlug ? `/intel/${r.intelSlug}` : kind !== "intel" && r.linkSlug && (isAdmin || !r.linkHidden) ? `/intel/${r.linkSlug}` : null,
      linkIntelId: poi.linkIntelId,
      regionId: poi.regionPoiId,
      kind,
      size: poi.size === "s" || poi.size === "l" ? poi.size : "m",
      importance: poi.importance === "low" || poi.importance === "medium" ? poi.importance : "high",
      hidden: poi.hidden,
      entryHidden,
      missions: byPoi.get(poi.id) ?? [],
    });
  }
  return out;
}

export type RegionMember = { id: string; label: string; href: string | null; hidden: boolean };

// Points tagged with a region label that links to this intel entry, for the "Locations in this region" list.
export async function loadRegionMembers(intelId: string, isAdmin: boolean): Promise<RegionMember[]> {
  const regions = await db.select({ id: mapPois.id }).from(mapPois).where(and(eq(mapPois.region, true), eq(mapPois.linkIntelId, intelId)));
  if (!regions.length) return [];
  const linked = alias(intelEntries, "member_link");
  const rows = await db
    .select({ poi: mapPois, intelName: intelEntries.name, intelSlug: intelEntries.slug, intelHidden: intelEntries.hidden, linkSlug: linked.slug, linkHidden: linked.hidden })
    .from(mapPois)
    .leftJoin(intelEntries, eq(mapPois.intelId, intelEntries.id))
    .leftJoin(linked, eq(mapPois.linkIntelId, linked.id))
    .where(inArray(mapPois.regionPoiId, regions.map((r) => r.id)));

  const out: RegionMember[] = [];
  for (const r of rows) {
    const entryHidden = !!r.poi.intelId && !!r.intelHidden;
    if (!isAdmin && (r.poi.hidden || entryHidden)) continue;
    const href = r.poi.intelId && r.intelSlug ? `/intel/${r.intelSlug}` : r.linkSlug && (isAdmin || !r.linkHidden) ? `/intel/${r.linkSlug}` : null;
    out.push({ id: r.poi.id, label: r.poi.label || r.intelName || "Unnamed", href, hidden: r.poi.hidden || entryHidden });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label));
}

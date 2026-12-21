"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { intelEntries, mapPois } from "@/db/schema";
import { requireAdmin } from "./helpers";

type Result = { ok: boolean; error?: string };

// A custom point, or (region: true) a text-only label for a general area of the map.
// A point can be tagged with a region label (a text label on the map)
async function checkRegionTag(id: string | null | undefined, selfId: string | null): Promise<{ ok: true; id: string | null } | { ok: false; error: string }> {
  if (!id) return { ok: true, id: null };
  if (!/^[0-9a-f-]{36}$/i.test(id) || id === selfId) return { ok: false, error: "Pick a region from the list." };
  const target = await db.query.mapPois.findFirst({ where: eq(mapPois.id, id) });
  return target?.region ? { ok: true, id: target.id } : { ok: false, error: "That region no longer exists." };
}

async function checkIntelLink(id: string | null | undefined): Promise<{ ok: true; id: string | null } | { ok: false; error: string }> {
  if (!id) return { ok: true, id: null };
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: "Pick an intel entry from the list." };
  const entry = await db.query.intelEntries.findFirst({ where: eq(intelEntries.id, id) });
  return entry ? { ok: true, id: entry.id } : { ok: false, error: "That intel entry no longer exists." };
}

export async function createManualPoi(label: string, x: number, y: number, opts: { region?: boolean; size?: string; linkIntelId?: string | null; importance?: string; regionId?: string | null } = {}): Promise<Result> {
  const user = await requireAdmin();
  const name = String(label || "").trim().slice(0, 80);
  if (!name) return { ok: false, error: "Give the point a name." };
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return { ok: false, error: "That spot is outside the map." };
  const link = await checkIntelLink(opts.linkIntelId);
  if (!link.ok) return { ok: false, error: link.error };
  const tag = await checkRegionTag(opts.regionId, null);
  if (!tag.ok) return { ok: false, error: tag.error };
  const region = !!opts.region;
  const size = opts.size === "s" || opts.size === "l" ? opts.size : "m";
  await db.insert(mapPois).values({ label: name, x, y, region, size: region ? size : null, linkIntelId: link.id, regionPoiId: region ? null : tag.id, importance: opts.importance === "low" || opts.importance === "medium" ? opts.importance : "high", createdBy: user.id });
  revalidatePath("/map");
  return { ok: true };
}

export async function setPoiHidden(id: string, hidden: boolean): Promise<Result> {
  await requireAdmin();
  await db.update(mapPois).set({ hidden }).where(eq(mapPois.id, id));
  revalidatePath("/map");
  return { ok: true };
}

// Removes a point. For a linked point this only removes its place on the map, not the intel entry or mission.
export async function deletePoi(id: string): Promise<Result> {
  await requireAdmin();
  await db.delete(mapPois).where(eq(mapPois.id, id));
  revalidatePath("/map");
  return { ok: true };
}

// Fix a typo, change a region label's text size, or move a point. Linked points take their name from the
// intel entry or mission, so those are renamed by editing that entry.
export async function updatePoi(id: string, patch: { label?: string; size?: string; x?: number; y?: number; linkIntelId?: string | null; importance?: string; regionId?: string | null }): Promise<Result> {
  await requireAdmin();
  const poi = await db.query.mapPois.findFirst({ where: eq(mapPois.id, id) });
  if (!poi) return { ok: false, error: "That point no longer exists." };
  const set: Partial<typeof mapPois.$inferInsert> = {};
  if (patch.label !== undefined) {
    if (poi.intelId || poi.eventId) return { ok: false, error: "Rename this by editing its intel entry or mission." };
    const name = patch.label.trim().slice(0, 80);
    if (!name) return { ok: false, error: "The name can't be empty." };
    set.label = name;
  }
  if (patch.linkIntelId !== undefined) {
    if (poi.intelId) return { ok: false, error: "This point already opens its own intel entry." };
    const link = await checkIntelLink(patch.linkIntelId);
    if (!link.ok) return { ok: false, error: link.error };
    set.linkIntelId = link.id;
  }
  if (patch.regionId !== undefined && !poi.region) {
    const tag = await checkRegionTag(patch.regionId, poi.id);
    if (!tag.ok) return { ok: false, error: tag.error };
    set.regionPoiId = tag.id;
  }
  if (patch.importance !== undefined && !poi.region) set.importance = patch.importance === "low" || patch.importance === "medium" ? patch.importance : "high";
  if (patch.size !== undefined && poi.region) set.size = patch.size === "s" || patch.size === "l" ? patch.size : "m";
  if (patch.x !== undefined || patch.y !== undefined) {
    const { x, y } = patch;
    if (x === undefined || y === undefined || !(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return { ok: false, error: "That spot is outside the map." };
    set.x = x;
    set.y = y;
  }
  if (Object.keys(set).length) await db.update(mapPois).set(set).where(eq(mapPois.id, id));
  revalidatePath("/map");
  return { ok: true };
}

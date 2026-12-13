"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { mapPois } from "@/db/schema";
import { requireAdmin } from "./helpers";

type Result = { ok: boolean; error?: string };

// A custom point, or (region: true) a text-only label for a general area of the map.
export async function createManualPoi(label: string, x: number, y: number, opts: { region?: boolean; size?: string } = {}): Promise<Result> {
  const user = await requireAdmin();
  const name = String(label || "").trim().slice(0, 80);
  if (!name) return { ok: false, error: "Give the point a name." };
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return { ok: false, error: "That spot is outside the map." };
  const region = !!opts.region;
  const size = opts.size === "s" || opts.size === "l" ? opts.size : "m";
  await db.insert(mapPois).values({ label: name, x, y, region, size: region ? size : null, createdBy: user.id });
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
export async function updatePoi(id: string, patch: { label?: string; size?: string; x?: number; y?: number }): Promise<Result> {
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

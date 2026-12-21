import { eq } from "drizzle-orm";
import type { db } from "@/db";
import { mapPois } from "@/db/schema";

type Executor = Pick<typeof db, "select" | "insert" | "update" | "delete">;

function importanceOf(value: FormDataEntryValue | null): "low" | "medium" | "high" {
  return value === "low" || value === "medium" ? value : "high";
}

function coord(value: FormDataEntryValue | null): number | null {
  if (value === null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : null;
}

// Saves the "Choose on map" result from an intel/mission form: sets or moves the entry's point, or removes it.
export async function applyMapPoint(tx: Executor, kind: "intel" | "event", entryId: string, formData: FormData, userId: string) {
  const col = kind === "intel" ? mapPois.intelId : mapPois.eventId;
  const x = coord(formData.get("mapX"));
  const y = coord(formData.get("mapY"));
  if (x !== null && y !== null) {
    const [existing] = await tx.select({ id: mapPois.id }).from(mapPois).where(eq(col, entryId)).limit(1);
    const importance = importanceOf(formData.get("mapImportance"));
    if (existing) await tx.update(mapPois).set({ x, y, importance }).where(eq(mapPois.id, existing.id));
    else await tx.insert(mapPois).values({ x, y, importance, createdBy: userId, intelId: kind === "intel" ? entryId : null, eventId: kind === "event" ? entryId : null });
  } else if (formData.get("mapClear") === "1") {
    await tx.delete(mapPois).where(eq(col, entryId));
  }
}

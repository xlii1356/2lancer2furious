"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { mapPois } from "@/db/schema";
import { requireAdmin } from "./helpers";

type Result = { ok: boolean; error?: string };

export async function createManualPoi(label: string, x: number, y: number): Promise<Result> {
  const user = await requireAdmin();
  const name = String(label || "").trim().slice(0, 80);
  if (!name) return { ok: false, error: "Give the point a name." };
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return { ok: false, error: "That spot is outside the map." };
  await db.insert(mapPois).values({ label: name, x, y, createdBy: user.id });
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

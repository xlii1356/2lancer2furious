import { asc } from "drizzle-orm";
import { db } from "@/db";
import { intelEntries } from "@/db/schema";
import { getOptionalUser } from "@/app/actions/helpers";
import { loadMapPois } from "@/lib/mapData";
import { WorldMapClient } from "@/components/WorldMapClient";

export default async function MapPage({ searchParams }: { searchParams: Promise<{ focus?: string; mission?: string }> }) {
  const user = await getOptionalUser();
  const isAdmin = user?.role === "admin";
  const { focus = null, mission = null } = await searchParams;
  const missionId = mission && /^[0-9a-f-]{36}$/i.test(mission) ? mission : null;
  // "Show on map" from a mission reveals that mission at its point for this page load only
  const pois = await loadMapPois({ isAdmin, focusMissionId: missionId });
  const focusId = pois.some((p) => p.id === focus) ? focus : null;
  // Intel entries an admin can link a label to
  const intelOptions = isAdmin ? await db.select({ id: intelEntries.id, name: intelEntries.name, category: intelEntries.category }).from(intelEntries).orderBy(asc(intelEntries.name)) : [];
  return <WorldMapClient pois={pois} isAdmin={isAdmin} focusId={focusId} intelOptions={intelOptions} />;
}

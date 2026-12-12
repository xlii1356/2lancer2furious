import { getOptionalUser } from "@/app/actions/helpers";
import { loadMapPois } from "@/lib/mapData";
import { WorldMapClient } from "@/components/WorldMapClient";

export default async function MapPage({ searchParams }: { searchParams: Promise<{ focus?: string }> }) {
  const user = await getOptionalUser();
  const isAdmin = user?.role === "admin";
  const focus = (await searchParams).focus ?? null;
  const pois = await loadMapPois({ isAdmin, focusId: focus });
  return <WorldMapClient pois={pois} isAdmin={isAdmin} focusId={pois.some((p) => p.id === focus) ? focus : null} />;
}

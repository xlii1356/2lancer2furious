import { requireAdmin } from "@/app/actions/helpers"; import { saveIntelEntry } from "@/app/actions/intel"; import { RichTextEditor } from "@/components/RichTextEditor"; import { ImageUpload } from "@/components/ImageUpload"; import { db } from "@/db";  import { intelEntries, mapPois } from "@/db/schema"; import { asc, eq } from "drizzle-orm"; import { MapPicker } from "@/components/MapPicker"; import { loadMapPois } from "@/lib/mapData"; import { notFound } from "next/navigation";

const SUGGESTED_CATEGORIES = ["Location", "Contact", "Population", "Organization", "Event", "Person"];

export default async function NewIntelEntry({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  await requireAdmin();
  const id = (await searchParams).id;
  const entry = id ? await db.query.intelEntries.findFirst({ where: eq(intelEntries.id, id) }) : null;
  if (id && !entry) notFound();
  const linkTargets = (await db.select({ name: intelEntries.name, slug: intelEntries.slug, category: intelEntries.category, hidden: intelEntries.hidden }).from(intelEntries).orderBy(asc(intelEntries.name))).filter((t) => t.slug !== entry?.slug);
  const existingPoi = entry ? await db.query.mapPois.findFirst({ where: eq(mapPois.intelId, entry.id) }) : null;
  const mapContext = (await loadMapPois({ isAdmin: true })).filter((p) => p.id !== existingPoi?.id);
  return (
    <>
      <h1 className="text-3xl font-bold">{entry ? "Edit intel entry" : "New intel entry"}</h1>
      <form action={saveIntelEntry} className="mt-6 space-y-4">
        {entry && <input type="hidden" name="id" value={entry.id} />}
        <label>Name<input name="name" required defaultValue={entry?.name} /></label>
        <label>
          Category
          <input name="category" list="intel-categories" required defaultValue={entry?.category} placeholder="Location, Contact, Faction..." />
          <datalist id="intel-categories">
            {SUGGESTED_CATEGORIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label className="flex cursor-pointer items-center gap-3">
          <input type="checkbox" name="hidden" defaultChecked={entry?.hidden} className="!w-4 !p-0 h-4 shrink-0 accent-[#c0403c]" />
          <span>Hidden — only admins can see this entry until you unhide it</span>
        </label>
        <label>Picture<ImageUpload name="imageUrl" defaultValue={entry?.imageUrl} /></label>
        <div>Write-up<RichTextEditor name="body" defaultValue={entry?.body as object} linkTargets={linkTargets} /></div>
        <div>World map location <span className="text-xs text-text-mid">(optional)</span><div className="mt-2"><MapPicker defaultPoint={existingPoi ? { x: existingPoi.x, y: existingPoi.y } : null} pois={mapContext} defaultImportance={existingPoi?.importance === "low" || existingPoi?.importance === "medium" ? existingPoi.importance : "high"} /></div></div>
        <button>{entry ? "Save changes" : "Post"}</button>
      </form>
    </>
  );
}

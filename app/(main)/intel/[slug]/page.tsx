import Link from "next/link"; import Image from "next/image"; import { notFound } from "next/navigation"; import { loadRegionMembers } from "@/lib/mapData"; import { db } from "@/db"; import { intelEntries, intelNotes, users, mapPois } from "@/db/schema"; import { asc, eq } from "drizzle-orm"; import { getOptionalUser } from "@/app/actions/helpers"; import { deleteIntelEntry, setIntelHidden } from "@/app/actions/intel"; import { saveIntelNotes } from "@/app/actions/intelNotes"; import { TiptapRenderer } from "@/components/TiptapRenderer"; import { RichTextEditor } from "@/components/RichTextEditor"; import { NotesToggle } from "@/components/NotesToggle"; import { DeleteButton } from "@/components/DeleteButton";

const emptyDoc = { type: "doc", content: [{ type: "paragraph" }] };

export default async function IntelEntryPage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await getOptionalUser();
  const slug = (await params).slug;
  const entry = await db.query.intelEntries.findFirst({ where: eq(intelEntries.slug, slug) });
  const isAdmin = user?.role === "admin";
  if (!entry || (entry.hidden && !isAdmin)) notFound();
  const poi = await db.query.mapPois.findFirst({ where: eq(mapPois.intelId, entry.id) });
  const members = await loadRegionMembers(entry.id, isAdmin);
  const linkTargets = user ? (await db.select({ name: intelEntries.name, slug: intelEntries.slug, category: intelEntries.category, hidden: intelEntries.hidden }).from(intelEntries).where(isAdmin ? undefined : eq(intelEntries.hidden, false)).orderBy(asc(intelEntries.name))).filter((t) => t.slug !== entry.slug) : [];

  const notesRow = await db.select({ note: intelNotes, editor: users }).from(intelNotes).leftJoin(users, eq(users.id, intelNotes.updatedBy)).where(eq(intelNotes.entryId, entry.id)).then((r) => r[0]);

  return (
    <article>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow">{entry.category}</p>
          <h1 className="mt-1 text-3xl font-bold text-text-hi">{entry.name}</h1>
          {poi && (isAdmin || !poi.hidden) && <Link className="button mt-3 inline-block" href={`/map?focus=${poi.id}`}>Show on map</Link>}
        </div>
        {isAdmin && <div className="flex shrink-0 gap-2"><form action={setIntelHidden.bind(null, entry.id, !entry.hidden)}><button className="button">{entry.hidden ? "Unhide" : "Hide"}</button></form><Link className="button" href={`/intel/new?id=${entry.id}`}>Edit</Link><DeleteButton action={deleteIntelEntry.bind(null, entry.id)} label="intel entry" /></div>}
      </div>

      {entry.hidden && <p className="mt-4 border border-primary px-3 py-2 text-sm text-text-hi">Hidden — only admins can see this entry.</p>}

      {entry.imageUrl && (
        <Image src={entry.imageUrl} alt={entry.name} width={512} height={384} priority className="float-left mr-6 mb-4 mt-6 w-full max-w-[512px] border border-separator" unoptimized />
      )}

      <div className="prose-content mt-8 text-text-hi"><TiptapRenderer document={entry.body as never} /></div>

      {members.length > 0 && (
        <section className="mt-10 clear-both border-t border-separator pt-6">
          <h2 className="text-xl font-bold uppercase tracking-wide text-text-hi">Locations in this region</h2>
          <ul className="mt-3 divide-y divide-separator border border-separator">
            {members.map((m) => (
              <li key={m.id} className={`flex items-center justify-between gap-4 px-4 py-3 ${m.hidden ? "opacity-60" : ""}`}>
                <span className="text-text-hi">
                  {m.href ? <Link href={m.href} className="text-primary">{m.label}</Link> : m.label}
                  {m.hidden && <span className="ml-2 text-xs uppercase tracking-widest text-text-mid">hidden</span>}
                </span>
                <Link href={`/map?focus=${m.id}`} className="shrink-0 text-sm text-text-mid hover:text-primary">Show on map</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-10 clear-both border-t border-separator pt-6">
        <h2 className="font-display text-xl font-bold uppercase tracking-wide text-text-hi">Notes</h2>
        {notesRow?.note.updatedBy && (
          <p className="mt-1 text-xs text-text-mid">
            Last edited by {notesRow.editor?.username || notesRow.editor?.name} · {notesRow.note.updatedAt.toLocaleString()}
          </p>
        )}
        {user ? (
          <NotesToggle
            readView={
              notesRow ? (
                <div className="prose-content text-text-hi">
                  <TiptapRenderer document={notesRow.note.body as never} />
                </div>
              ) : (
                <p className="text-text-mid">No notes yet — click the pencil to add some.</p>
              )
            }
            editView={
              <div className="border border-separator bg-void p-4">
                <p className="text-xs text-text-mid">Shared notes any pilot can add to or edit.</p>
                <form action={saveIntelNotes} className="mt-3 space-y-3">
                  <input type="hidden" name="entryId" value={entry.id} />
                  <input type="hidden" name="slug" value={slug} />
                  <RichTextEditor name="body" defaultValue={(notesRow?.note.body as object) || emptyDoc} linkTargets={linkTargets} />
                  <button className="w-full">Save notes</button>
                </form>
              </div>
            }
          />
        ) : notesRow ? (
          <div className="prose-content mt-3 text-text-hi">
            <TiptapRenderer document={notesRow.note.body as never} />
          </div>
        ) : (
          <p className="mt-3 text-text-mid">
            No notes yet — <Link className="text-primary" href="/signin">log in</Link> to add some.
          </p>
        )}
      </section>
    </article>
  );
}

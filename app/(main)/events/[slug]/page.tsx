import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { events, eventNotes, intelEntries, pilotSheets, responses, signups, users, mapPois } from "@/db/schema";
import { asc, eq, desc } from "drizzle-orm";
import { getOptionalUser } from "@/app/actions/helpers";
import { claimSlot, releaseSlot } from "@/app/actions/signups";
import { deleteEvent } from "@/app/actions/events";
import { TiptapRenderer } from "@/components/TiptapRenderer";
import { CollapsibleContent } from "@/components/CollapsibleContent";
import { Avatar } from "@/components/Avatar";
import { DeleteButton } from "@/components/DeleteButton";
import { RichTextEditor } from "@/components/RichTextEditor";
import { NotesToggle } from "@/components/NotesToggle";
import { SessionNotesPanel } from "@/components/SessionNotesPanel";
import { saveEventNotes } from "@/app/actions/eventNotes";
import { deleteResponse } from "@/app/actions/responses";

const emptyDoc = { type: "doc", content: [{ type: "paragraph" }] };

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const user = await getOptionalUser();
  const slug = (await params).slug;
  const event = await db.query.events.findFirst({ where: eq(events.slug, slug) });
  if (!event) notFound();

  const claims = await db
    .select({ signup: signups, user: users })
    .from(signups)
    .innerJoin(users, eq(users.id, signups.userId))
    .where(eq(signups.eventId, event.id))
    .orderBy(asc(signups.createdAt));
  const entries = await db
    .select({ response: responses, user: users, callsign: pilotSheets.callsign })
    .from(responses)
    .innerJoin(users, eq(users.id, responses.authorId))
    .leftJoin(pilotSheets, eq(pilotSheets.userId, users.id))
    .where(eq(responses.eventId, event.id))
    .orderBy(desc(responses.date), desc(responses.updatedAt));

  const claimed = user ? claims.some(({ signup }) => signup.userId === user.id) : false;
  const myClaim = user ? claims.find(({ signup }) => signup.userId === user.id) : undefined;
  const iAmRequired = !!myClaim?.signup.required;
  const requiredNames = claims.filter(({ signup }) => signup.required).map(({ user: c }) => c.username || c.name || "Unknown pilot");
  const isAdmin = user?.role === "admin";
  const dates = (event.eventDates as string[]) || [];
  const locPoi = event.locationPoiId ? await db.query.mapPois.findFirst({ where: eq(mapPois.id, event.locationPoiId) }) : null;
  const locIntel = locPoi?.intelId ? await db.query.intelEntries.findFirst({ where: eq(intelEntries.id, locPoi.intelId) }) : null;
  const locVisible = !!locPoi && (isAdmin || (!locPoi.hidden && !locIntel?.hidden));
  const notesRow = await db.select({ note: eventNotes, editor: users }).from(eventNotes).leftJoin(users, eq(users.id, eventNotes.updatedBy)).where(eq(eventNotes.eventId, event.id)).then((r) => r[0]);
  const linkTargets = user ? await db.select({ name: intelEntries.name, slug: intelEntries.slug, category: intelEntries.category, hidden: intelEntries.hidden }).from(intelEntries).where(isAdmin ? undefined : eq(intelEntries.hidden, false)).orderBy(asc(intelEntries.name)) : [];
  const openSlots = event.slotCount ? Math.max(0, event.slotCount - claims.length) : 0;

  // Compute which dates the user has written for, and which they haven't
  const authoredDates = new Set<string>();
  let userWriteupCount = 0;
  if (user) {
    for (const e of entries) {
      if (e.response.authorId === user.id) {
        authoredDates.add(e.response.date);
        userWriteupCount++;
      }
    }
  }
  const unwrittenDates = dates.filter((d) => !authoredDates.has(d));

  return (
    <>
    <article className="lg:max-w-[calc(100vw-90px-23rem)]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-text-hi">{event.title}</h1>
          <p className="mt-2 text-text-mid">{dates.length ? dates.join(", ") : "No date set"}</p>
          {locPoi && locVisible && <Link className="button mt-3 inline-block" href={`/map?focus=${locPoi.id}&mission=${event.id}`}>Show on map</Link>}
          {requiredNames.length > 0 && (
            <p className="mt-1 text-text-hi"><span className="font-bold uppercase tracking-widest text-primary">Required:</span> {requiredNames.join(", ")}</p>
          )}
        </div>
        {isAdmin && (
          <div className="flex shrink-0 gap-2">
            <Link className="button" href={`/events/new?id=${event.id}`}>Edit</Link>
            <DeleteButton action={deleteEvent.bind(null, event.id)} label="mission" />
          </div>
        )}
      </div>

      <div className="prose-content mt-8 text-text-hi">
        <TiptapRenderer document={event.body as never} />
      </div>

      {event.slotCount && (
        <section className="mt-8 border border-separator bg-surface p-5">
          <h2 className="font-semibold text-text-hi">{claims.length} of {event.slotCount} slots claimed</h2>
          <div className="mt-3 flex items-center gap-1.5">
            {claims.map(({ signup, user: claimant }) => (
              <Avatar key={signup.id} id={claimant.id} url={claimant.avatarUrl} name={claimant.username} size={28} required={signup.required} />
            ))}
            {Array.from({ length: openSlots }).map((_, i) => (
              <span key={i} className="h-7 w-7 shrink-0 rounded-full border border-separator bg-void" />
            ))}
          </div>
          <div className="mt-4 space-y-2">
            {claims.map(({ signup, user: claimant }) => (
              <div key={signup.id} className="flex items-center gap-2 text-text-hi">
                <Avatar id={claimant.id} url={claimant.avatarUrl} name={claimant.username} required={signup.required} />
                <span>{claimant.username}</span>
                {signup.required && <span className="border border-primary px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-primary">Required</span>}
              </div>
            ))}
          </div>
          {user && iAmRequired ? (
            <p className="mt-4 text-sm text-text-mid">You&apos;re a required pilot for this mission, so your slot is held for you.</p>
          ) : user ? (
            <form className="mt-4" action={claimed ? releaseSlot.bind(null, event.id, slug) : claimSlot.bind(null, event.id, slug)}>
              <button disabled={!claimed && claims.length >= event.slotCount}>
                {claimed ? "Release my slot" : claims.length >= event.slotCount ? "Full" : "Claim a slot"}
              </button>
            </form>
          ) : (
            <p className="mt-4 text-sm text-text-mid">
              <Link className="text-primary" href="/signin">Log in</Link> to claim a slot.
            </p>
          )}
        </section>
      )}

      {user ? (
        <div className="mt-8 space-x-4">
          {unwrittenDates.length > 0 ? (
            <Link className="button inline-block" href={`/events/${slug}/respond?date=${unwrittenDates[0]}`}>
              Write your writeup
            </Link>
          ) : (
            <button className="button inline-block opacity-50" disabled>
              Write your writeup
            </button>
          )}
          <span className="text-sm text-text-mid">
            {unwrittenDates.length === 0
              ? "All writeups submitted"
              : `${userWriteupCount} writeup${userWriteupCount !== 1 ? "s" : ""} posted`}
          </span>
        </div>
      ) : (
        <p className="mt-8 text-sm text-text-mid">
          <Link className="text-primary" href="/signin">Log in</Link> to post a writeup.
        </p>
      )}

      <section className="mt-10 space-y-8">
        <h2 className="text-2xl font-bold text-text-hi">Writeups</h2>
        {entries.map(({ response, user: author, callsign }) => {
          const isOwner = user && response.authorId === user.id;
          return (
            <div key={response.id} className="border-t border-separator pt-6">
              <div className="mb-3 flex items-center gap-3">
                <Avatar id={author.id} url={author.avatarUrl} name={callsign || author.username} />
                <div>
                  <strong className="text-text-hi">{callsign || author.username || author.name}</strong>
                  <div className="text-sm text-text-mid">
                    Session Date: {response.date} · Posted on {response.updatedAt.toLocaleDateString()}
                    {isOwner && (
                      <span className="ml-2 text-xs text-text-mid">(you)</span>
                    )}
                  </div>
                </div>
                <div className="ml-auto flex gap-2">
                  {isOwner && (
                    <Link className="button" href={`/events/${slug}/respond?date=${response.date}`}>
                      Edit
                    </Link>
                  )}
                  {isOwner && (
                    <DeleteButton
                      action={deleteResponse.bind(null, response.id, slug)}
                      label="writeup"
                    />
                  )}
                </div>
              </div>
              <div className="prose-content text-text-hi">
                <CollapsibleContent>
                  <TiptapRenderer document={response.body as never} />
                </CollapsibleContent>
              </div>
            </div>
          );
        })}
      </section>
    </article>

    <SessionNotesPanel edited={notesRow?.note.updatedBy ? `Last edited by ${notesRow.editor?.username || notesRow.editor?.name} · ${notesRow.note.updatedAt.toLocaleString()}` : undefined}>
      {user ? (
        <NotesToggle
          readView={
            notesRow ? (
              <div className="prose-content text-text-hi">
                <TiptapRenderer document={notesRow.note.body as never} />
              </div>
            ) : (
              <p className="text-text-mid">No session notes yet — click the pencil to add some.</p>
            )
          }
          editView={
            <div className="border border-separator bg-void p-3">
              <p className="text-xs text-text-mid">Shared notes any pilot can add to or edit.</p>
              <form action={saveEventNotes} className="mt-3 space-y-3">
                <input type="hidden" name="eventId" value={event.id} />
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
          No session notes yet — <Link className="text-primary" href="/signin">log in</Link> to add some.
        </p>
      )}
    </SessionNotesPanel>
    </>
  );
}

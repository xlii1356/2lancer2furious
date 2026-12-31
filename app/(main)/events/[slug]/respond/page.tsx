import { notFound } from "next/navigation";
import { db } from "@/db";
import { events, responses } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { currentUser } from "@/app/actions/helpers";
import { saveResponse } from "@/app/actions/responses";
import { RichTextEditor } from "@/components/RichTextEditor";

export default async function Respond({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ date?: string }>;
}) {
  const user = await currentUser();
  const slug = (await params).slug;
  const event = await db.query.events.findFirst({ where: eq(events.slug, slug) });
  if (!event) notFound();

  const dates = (event.eventDates as string[]) || [];

  // Get all dates the user has already written for this event
  const userResponses = await db.query.responses.findMany({
    where: and(eq(responses.eventId, event.id), eq(responses.authorId, user.id)),
    columns: { date: true },
  });
  const authoredDates = new Set(userResponses.map((r) => r.date));
  const editingDate = (await searchParams).date;
  // When editing (date provided via URL), always include that date in the dropdown
  const availableDates = dates.filter((d) => !authoredDates.has(d) || d === editingDate);

  // Pre-selected date from URL query param
  const preselectedDate = (await searchParams).date || availableDates[0] || "";

  // Load existing writeup for the selected date (if any)
  const existingResponse = preselectedDate
    ? await db.query.responses.findFirst({
        where: and(eq(responses.eventId, event.id), eq(responses.authorId, user.id), eq(responses.date, preselectedDate)),
      })
    : null;

  return (
    <>
      <h1 className="text-3xl font-bold">Your writeup</h1>
      {dates.length === 0 && (
        <p className="mt-2 text-sm text-mission-failure">This mission has no dates set. Ask an admin to add dates first.</p>
      )}
      {availableDates.length === 0 && (
        <p className="mt-2 text-sm text-mission-failure">You&apos;ve already written up every date for this mission.</p>
      )}
      <form action={saveResponse} className="mt-6 space-y-4">
        <input type="hidden" name="eventId" value={event.id} />
        <input type="hidden" name="slug" value={slug} />
        <label>
          Date
          <select name="date" required defaultValue={preselectedDate} disabled={availableDates.length === 0}>
            <option value="" disabled>
              Select a date…
            </option>
            {availableDates.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <div>
          Writeup
          <RichTextEditor name="body" defaultValue={existingResponse?.body as object} allowVideo />
        </div>
        <button>{existingResponse ? "Update writeup" : "Post writeup"}</button>
      </form>
    </>
  );
}

import { notFound } from "next/navigation";
import { db } from "@/db";
import { events, responses } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { currentUser } from "@/app/actions/helpers";
import { saveResponse } from "@/app/actions/responses";
import { RichTextEditor } from "@/components/RichTextEditor";

export default async function Respond({ params }: { params: Promise<{ slug: string }> }) {
  const user = await currentUser();
  const slug = (await params).slug;
  const event = await db.query.events.findFirst({ where: eq(events.slug, slug) });
  if (!event) notFound();

  const dates = (event.eventDates as string[]) || [];
  const response = await db.query.responses.findFirst({
    where: and(eq(responses.eventId, event.id), eq(responses.authorId, user.id)),
    orderBy: (r, { desc }) => desc(r.updatedAt),
  });

  return (
    <>
      <h1 className="text-3xl font-bold">Your writeup</h1>
      {dates.length === 0 && (
        <p className="mt-2 text-sm text-mission-failure">This mission has no dates set. Ask an admin to add dates first.</p>
      )}
      <form action={saveResponse} className="mt-6 space-y-4">
        <input type="hidden" name="eventId" value={event.id} />
        <input type="hidden" name="slug" value={slug} />
        <label>
          Date
          <select name="date" required defaultValue={response?.date} disabled={dates.length === 0}>
            <option value="" disabled>
              Select a date…
            </option>
            {dates.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <div>
          Writeup
          <RichTextEditor name="body" defaultValue={response?.body as object} allowVideo />
        </div>
        <button>{response ? "Update writeup" : "Post writeup"}</button>
      </form>
    </>
  );
}

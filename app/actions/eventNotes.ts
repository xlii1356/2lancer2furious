"use server";
import { db } from "@/db";
import { eventNotes } from "@/db/schema";
import { currentUser } from "./helpers";
import { revalidatePath } from "next/cache";

export async function saveEventNotes(formData: FormData) {
  const user = await currentUser();
  const eventId = String(formData.get("eventId"));
  const slug = String(formData.get("slug"));
  const raw = String(formData.get("body") || "");
  let body: object = { type: "doc", content: [{ type: "paragraph" }] };
  if (raw) { try { body = JSON.parse(raw); } catch { /* keep empty doc */ } }

  await db
    .insert(eventNotes)
    .values({ eventId, body, updatedBy: user.id })
    .onConflictDoUpdate({ target: eventNotes.eventId, set: { body, updatedBy: user.id, updatedAt: new Date() } });

  revalidatePath(`/events/${slug}`);
}

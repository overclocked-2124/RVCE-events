import { redirect } from "next/navigation";
import { getSession } from "@/src/bff/auth";
import { EventEditor } from "@/src/components/club/event-editor";

export default async function NewEventPage() {
  if ((await getSession())?.role !== "club") redirect("/club/login");
  return <EventEditor />;
}

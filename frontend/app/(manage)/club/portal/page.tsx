import { redirect } from "next/navigation";
import { getSession } from "@/src/bff/auth";
import { ClubPortal } from "@/src/components/club/club-portal";

export default async function ClubWorkspacePage() {
  if ((await getSession())?.role !== "club") redirect("/club/login");
  return <ClubPortal initialView="workspace" />;
}

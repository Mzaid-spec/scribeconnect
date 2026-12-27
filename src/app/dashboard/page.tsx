import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth";

export default async function Dashboard() {
  redirect(`/${(await requireProfile()).role}`);
}
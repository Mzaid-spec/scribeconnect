import type { Metadata } from "next";
import Link from "next/link";
import { markAllRead } from "@/app/actions";
import { Band } from "@/components/band";
import { Empty } from "@/components/exam";
import { LocalTime } from "@/components/local-time";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Notifications" };

type Notification = {
  id: string; request_id: string | null; message: string; read_at: string | null; created_at: string;
};

export default async function NotificationsPage() {
  await requireProfile();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, request_id, message, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  const items = data as Notification[];

  return (
    <div className="space-y-8">
      <Band title="Notifications" action={items.some((n) => !n.read_at) && (
        <form action={markAllRead}><button className="btn btn-mark">Mark all as read</button></form>
      )} />
      {items.length ? (
        <ul className="max-w-3xl space-y-3">
          {items.map((n) => (
            <li key={n.id} className={n.read_at ? "panel" : "panel note"}>
              <p className={n.read_at ? "" : "font-bold"}>
                {!n.read_at && <span className="sr-only">Unread: </span>}{n.message}
              </p>
              <p className="flex flex-wrap gap-x-4 text-muted">
                <LocalTime from={n.created_at} />
                {n.request_id && (
                  <Link href={`/requests/${n.request_id}`} className="link">
                    Open exam<span className="sr-only">: {n.message}</span>
                  </Link>
                )}
              </p>
            </li>
          ))}
        </ul>
      ) : <Empty><p>Updates about your exams will appear here.</p></Empty>}
    </div>
  );
}
"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** Listens for new notifications, announces them and refreshes the page data. */
export function LiveUpdates({ userId }: { userId: string }) {
  const router = useRouter();
  const [latest, setLatest] = useState("");

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    const channel = supabase.channel(`notifications:${userId}`).on(
      "postgres_changes",
      { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
      (payload) => {
        setLatest(String(payload.new.message));
        router.refresh();
      },
    );
    supabase.realtime.setAuth().then(() => {
      if (active) channel.subscribe();
    });
    // If the live connection drops, returning to the tab still brings things up to date.
    const onFocus = () => router.refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
      supabase.removeChannel(channel);
    };
  }, [userId, router]);

  return <span role="status" className="sr-only">{latest && `New notification: ${latest}`}</span>;
}
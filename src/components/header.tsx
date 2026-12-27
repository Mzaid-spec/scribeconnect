import Link from "next/link";
import { logOut } from "@/app/actions";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";
import { LiveUpdates } from "./live-updates";
import { NavLinks, type NavItem } from "./nav-links";

const NAV: Record<Role, NavItem[]> = {
  student: [
    { href: "/student", label: "My exams", icon: "home" },
    { href: "/student/new", label: "New request", icon: "plus" },
  ],
  scribe: [
    { href: "/scribe", label: "Exams", icon: "home" },
    { href: "/scribe/profile", label: "My profile", icon: "user" },
  ],
  admin: [
    { href: "/admin", label: "Requests", icon: "list" },
    { href: "/admin/scribes", label: "Scribes", icon: "users" },
  ],
};

export async function Header() {
  const profile = await getProfile();
  let unread = 0;
  if (profile) {
    const supabase = await createClient();
    const { count } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null);
    unread = count ?? 0;
  }

  return (
    <header className="border-b border-line bg-paper">
      <div className="mx-auto flex min-h-16 max-w-[68rem] items-center gap-3 px-4 sm:px-6">
        <Link href={profile ? `/${profile.role}` : "/"} className="flex min-h-11 items-center text-xl font-extrabold tracking-tight">
          Scribe<span className="ml-0.5 rounded-md bg-mark px-1.5 text-on-mark">Connect</span>
        </Link>
        {profile ? (
          <>
            <NavLinks items={[...NAV[profile.role], { href: "/notifications", label: "Notifications", icon: "bell", count: unread }]} />
            <form action={logOut} className="ml-auto">
              <button className="min-h-11 rounded-xl px-3 font-bold hover:bg-pen/10">Log out</button>
            </form>
            <LiveUpdates userId={profile.id} />
          </>
        ) : (
          <nav aria-label="Main" className="ml-auto flex items-center gap-1 whitespace-nowrap">
            <Link href="/login" className="flex min-h-11 items-center rounded-xl px-3 font-bold hover:bg-pen/10">Log in</Link>
            <Link href="/signup" className="btn btn-main max-sm:px-3.5">Sign up</Link>
          </nav>
        )}
      </div>
    </header>
  );
}
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icon";

export type NavItem = { href: string; label: string; icon: IconName; count?: number };

function Count({ value }: { value?: number }) {
  if (!value) return null;
  return (
    <span className="min-w-6 rounded-full bg-mark px-1.5 text-center text-sm font-bold leading-6 text-on-mark">
      {value > 99 ? "99+" : value}<span className="sr-only"> unread</span>
    </span>
  );
}

/** A top menu on wide screens and a thumb-height bar on phones. */
export function NavLinks({ items }: { items: NavItem[] }) {
  const path = usePathname();
  const current = (href: string) => (path === href ? "page" : undefined);
  return (
    <>
      <nav aria-label="Main" className="ml-2 hidden flex-1 items-center gap-1 md:flex">
        {items.map((item) => (
          <Link key={item.href} href={item.href} aria-current={current(item.href)}
            className="flex min-h-11 items-center gap-2 rounded-xl px-3 font-bold hover:bg-pen/10 aria-[current]:bg-pen/10 aria-[current]:text-pen">
            {item.label}<Count value={item.count} />
          </Link>
        ))}
      </nav>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] md:hidden">
        {items.map((item) => (
          <Link key={item.href} href={item.href} aria-current={current(item.href)}
            className="group relative flex min-h-16 flex-1 flex-col items-center justify-center text-sm font-bold text-muted aria-[current]:text-pen">
            <span className="rounded-full px-4 py-0.5 group-aria-[current]:bg-pen/15"><Icon name={item.icon} /></span>
            {item.label}
            <span className="absolute left-1/2 top-1 ml-1.5"><Count value={item.count} /></span>
          </Link>
        ))}
      </nav>
    </>
  );
}
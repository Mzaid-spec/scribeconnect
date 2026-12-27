"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** True once running in the browser, where the user's own time zone is known. */
export const useInBrowser = () => useSyncExternalStore(subscribe, () => true, () => false);

const day: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short", year: "numeric" };
const time: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit" };

/** Calendar-style date. Decorative: the full date is always written beside it. */
export function DateTile({ iso }: { iso: string }) {
  const zone = useInBrowser() ? {} : { timeZone: "UTC" };
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { ...options, ...zone }).format(new Date(iso));
  return (
    <span aria-hidden="true" className="h-fit w-16 shrink-0 overflow-hidden rounded-xl border-2 border-cobalt bg-white text-center leading-none text-on-mark">
      <span className="block bg-cobalt py-1 font-bold text-white">{part({ month: "short" })}</span>
      <span className="block py-1.5 text-3xl font-extrabold tabular-nums">{part({ day: "numeric" })}</span>
    </span>
  );
}

/** Shows a time in the viewer's time zone (UTC, labelled, until the page is ready). */
export function LocalTime({ from, to }: { from: string; to?: string }) {
  const inBrowser = useInBrowser();
  const zone = inBrowser ? {} : { timeZone: "UTC" };
  const format = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { ...options, ...zone }).format(new Date(iso));
  return (
    <time dateTime={from}>
      {format(from, day)}, {format(from, time)}
      {to && ` to ${format(to, time)}`}
      {!inBrowser && " UTC"}
    </time>
  );
}
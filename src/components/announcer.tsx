"use client";

import { useEffect, useState } from "react";

const EVENT = "scribeconnect:announce";

/** Shows a success message that outlives the form that caused it. */
export const announce = (message: string) =>
  window.dispatchEvent(new CustomEvent(EVENT, { detail: message }));

export function Announcer() {
  const [message, setMessage] = useState("");
  useEffect(() => {
    const show = (event: Event) => setMessage((event as CustomEvent<string>).detail);
    window.addEventListener(EVENT, show);
    return () => window.removeEventListener(EVENT, show);
  }, []);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-20 z-20 md:bottom-6 flex justify-center">
      {message && (
        <p className="toast pointer-events-auto flex items-center gap-4 rounded-2xl bg-ink px-5 py-3 font-bold text-paper shadow-lg">
          {message}
          <button className="min-h-11 underline" onClick={() => setMessage("")}>Close</button>
        </p>
      )}
    </div>
  );
}
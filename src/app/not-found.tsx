import Link from "next/link";

export default function NotFound() {
  return (
    <div className="panel max-w-xl space-y-4">
      <h1>We could not find that page</h1>
      <p>It may have been filled by someone else, closed, or is not shared with your account.</p>
      <Link href="/dashboard" className="btn btn-main">Go to my dashboard</Link>
    </div>
  );
}
"use client";

export default function ErrorPage() {
  return (
    <div className="panel max-w-xl space-y-4" role="alert">
      <h1>This page could not load</h1>
      <p>Your saved information is safe. Check your connection, then reload the page.</p>
      <button className="btn btn-main" onClick={() => window.location.reload()}>Reload page</button>
    </div>
  );
}
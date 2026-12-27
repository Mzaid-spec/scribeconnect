// Runs once when the server starts.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.VERCEL) return;

  // On your own computer, also trust the certificates that the operating system trusts.
  // Antivirus tools such as Avast inspect secure connections with their own certificate,
  // and without this Node.js refuses to connect to Supabase. Checking stays fully on.
  const tls = await import("node:tls");
  tls.setDefaultCACertificates?.([
    ...tls.getCACertificates("default"),
    ...tls.getCACertificates("system"),
  ]);
}
// Shared by the seed and test scripts. Reads .env.local; nothing secret is printed.
import { randomBytes } from "node:crypto";
import { appendFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function need(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name} in .env.local. See README.md.`);
    process.exit(1);
  }
  return value;
}

const url = need("NEXT_PUBLIC_SUPABASE_URL");
const publicKey = need("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
const options = { auth: { persistSession: false, autoRefreshToken: false } };

/** Full access: only for creating test accounts, moving dates and cleaning up. */
export const service = createClient(url, need("SUPABASE_SECRET_KEY"), options);

export function testPassword(): string {
  if (!process.env.TEST_PASSWORD) {
    process.env.TEST_PASSWORD = randomBytes(12).toString("base64url");
    appendFileSync(".env.local", `\n# Password for all test accounts, created by the seed script\nTEST_PASSWORD=${process.env.TEST_PASSWORD}\n`);
    console.log("Created TEST_PASSWORD in .env.local");
  }
  return process.env.TEST_PASSWORD;
}

export const ACCOUNTS = {
  admin: { email: "admin@example.com", name: "Amina Admin", role: "admin" },
  student: { email: "student@example.com", name: "Sara Student", role: "student" },
  other: { email: "student2@example.com", name: "Omar Student", role: "student" },
  scribe1: { email: "scribe1@example.com", name: "Bilal Scribe", role: "scribe" },
  scribe2: { email: "scribe2@example.com", name: "Hina Scribe", role: "scribe" },
  scribe3: { email: "scribe3@example.com", name: "Yusuf Scribe", role: "scribe" },
} as const;

export type AccountName = keyof typeof ACCOUNTS;

/** Signs in the way the app does, so every permission rule applies. */
export async function signIn(name: AccountName): Promise<{ id: string; db: SupabaseClient }> {
  const db = createClient(url, publicKey, options);
  const { data, error } = await db.auth.signInWithPassword({
    email: ACCOUNTS[name].email,
    password: testPassword(),
  });
  if (error) throw new Error(`Could not sign in ${name}: ${error.message}. Run npm run seed first.`);
  return { id: data.user.id, db };
}
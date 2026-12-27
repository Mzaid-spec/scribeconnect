import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { createClient, isConfigured } from "./supabase/server";
import type { Profile, Role } from "./types";

export const getProfile = cache(async (): Promise<Profile | null> => {
  await connection(); // Never prerender: every page depends on who is signed in.
  if (!isConfigured()) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, role, full_name, phone, city")
    .eq("id", data.user.id)
    .single();
  if (error) throw new Error(`Could not load your profile: ${error.message}`);
  return profile as Profile;
});

/** Signed-in user, or a redirect. Pass a role to keep other roles out. */
export async function requireProfile(role?: Role): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (role && profile.role !== role) redirect(`/${profile.role}`);
  return profile;
}
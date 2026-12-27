"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { createClient, isConfigured } from "@/lib/supabase/server";
import type { ActionState } from "@/lib/types";
import {
  contactSchema, fieldErrors, loginSchema, requestSchema, scribeProfileSchema, signupSchema,
} from "@/lib/validation";

const NOT_CONFIGURED = "The database is not connected yet. Add the Supabase keys to .env.local.";
const CHECK_FIELDS = "Some answers need fixing. Check the highlighted fields.";

const OFFLINE = "We could not reach the database. Check your internet connection and try again.";

/** Messages raised by our own database functions are written for users; others are not. */
function toMessage(error: { code?: string; message: string }) {
  if (error.code === "P0001") return error.message;
  console.error(error);
  return "Something went wrong on our side. Please try again.";
}

async function call(name: string, args: Record<string, unknown>, ok: string): Promise<ActionState> {
  await requireProfile();
  const supabase = await createClient();
  const { error } = await supabase.rpc(name, args);
  // Refresh even after an error: it often means the page was out of date.
  revalidatePath("/", "layout");
  return error ? { error: toMessage(error) } : { ok };
}

export async function logIn(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: CHECK_FIELDS, fields: fieldErrors(parsed.error) };
  if (!isConfigured()) return { error: NOT_CONFIGURED };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "invalid_credentials") return { error: "That email and password do not match." };
    if (error.code === "email_not_confirmed") return { error: "Confirm your email first, using the link we sent you." };
    if (error.name === "AuthRetryableFetchError") return { error: OFFLINE };
    console.error(error);
    return { error: "We could not log you in. Please try again." };
  }
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signUp(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = signupSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: CHECK_FIELDS, fields: fieldErrors(parsed.error) };
  if (!isConfigured()) return { error: NOT_CONFIGURED };
  const { email, password, full_name, role } = parsed.data;
  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name, role }, emailRedirectTo: `${origin}/auth/callback` },
  });
  if (error) {
    if (error.code === "user_already_exists") return { error: "An account with this email already exists. Log in instead." };
    if (error.code === "weak_password") return { error: CHECK_FIELDS, fields: { password: "Choose a stronger password." } };
    if (error.name === "AuthRetryableFetchError") return { error: OFFLINE };
    if (error.code === "over_email_send_rate_limit") return { error: "Too many confirmation emails were sent. Please try again in an hour." };
    if (error.code === "email_address_invalid" || error.code === "email_address_not_authorized") return { error: CHECK_FIELDS, fields: { email: "We cannot send email to this address. Try another one." } };
    console.error(error);
    return { error: "We could not create your account. Please try again later." };
  }
  if (!data.session) return { ok: "Check your email and open the link to finish creating your account." };
  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function logOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  revalidatePath("/", "layout");
  redirect("/");
}

export async function saveRequest(_: ActionState, form: FormData): Promise<ActionState> {
  await requireProfile("student");
  const parsed = requestSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: CHECK_FIELDS, fields: fieldErrors(parsed.error) };
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_request", {
    p_id: form.get("id") || null,
    p_exam_name: v.exam_name, p_subject: v.subject, p_language: v.language, p_city: v.city,
    p_venue: v.venue, p_starts_at: v.starts_at, p_ends_at: v.ends_at,
    p_support_needed: v.support_needed, p_scribe_rules: v.scribe_rules,
  });
  if (error) return { error: toMessage(error) };
  revalidatePath("/", "layout");
  redirect(`/requests/${data}`);
}

export async function saveScribeProfile(_: ActionState, form: FormData): Promise<ActionState> {
  await requireProfile("scribe");
  const parsed = scribeProfileSchema.safeParse({
    ...Object.fromEntries(form),
    subjects: form.getAll("subjects"),
    languages: form.getAll("languages"),
  });
  if (!parsed.success) return { error: CHECK_FIELDS, fields: fieldErrors(parsed.error) };
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_scribe_profile", {
    p_full_name: v.full_name, p_phone: v.phone, p_city: v.city,
    p_subjects: v.subjects, p_languages: v.languages, p_education_level: v.education_level,
  });
  if (error) return { error: toMessage(error) };
  revalidatePath("/", "layout");
  redirect("/scribe");
}

export async function saveContact(_: ActionState, form: FormData): Promise<ActionState> {
  const profile = await requireProfile("student");
  const parsed = contactSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: CHECK_FIELDS, fields: fieldErrors(parsed.error) };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", profile.id);
  if (error) return { error: toMessage(error) };
  revalidatePath("/", "layout");
  return { ok: "Contact details saved." };
}

export async function reviewRequest(_: ActionState, form: FormData): Promise<ActionState> {
  const approve = form.get("decision") === "approve";
  return call("review_request", {
    p_request: form.get("id"),
    p_approve: approve,
    p_reason: form.get("reason"),
    p_seen_updated_at: form.get("updated_at"),
  }, approve ? "Approved. Matching scribes have been notified." : "Sent back to the student.");
}

export async function verifyScribe(_: ActionState, form: FormData): Promise<ActionState> {
  const verify = form.get("decision") === "verify";
  return call("verify_scribe", { p_scribe: form.get("id"), p_verify: verify },
    verify ? "Scribe verified." : "Scribe removed from matching.");
}

export async function acceptRequest(_: ActionState, form: FormData): Promise<ActionState> {
  if (form.get("meets_rules") !== "on") {
    return { error: CHECK_FIELDS, fields: { meets_rules: "Confirm this before accepting." } };
  }
  return call("accept_request",
    { p_request: form.get("id"), p_kind: form.get("kind"), p_meets_rules: true },
    "You are confirmed. The student has been notified.");
}

export async function withdraw(_: ActionState, form: FormData): Promise<ActionState> {
  const result = await call("withdraw_assignment", { p_request: form.get("id") }, "");
  if (result.error) return result;
  redirect("/scribe");
}

export async function cancelRequest(_: ActionState, form: FormData): Promise<ActionState> {
  return call("cancel_request", { p_request: form.get("id") }, "Request cancelled.");
}

export async function confirmCompletion(_: ActionState, form: FormData): Promise<ActionState> {
  return call("confirm_completion", { p_request: form.get("id") }, "Thank you. Your confirmation is saved.");
}

export async function markAllRead() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", profile.id)
    .is("read_at", null);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}
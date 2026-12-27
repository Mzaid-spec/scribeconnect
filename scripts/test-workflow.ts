// Runs the whole workflow on the real Supabase database with separate accounts.
// Run npm run seed first, then: npm run test:live
// It deletes the exams it creates, including their notifications.
import type { SupabaseClient } from "@supabase/supabase-js";
import { service, signIn } from "./supabase";

let failed = 0;
const created: string[] = [];

function check(name: string, ok: boolean, detail: unknown = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`);
  if (!ok) failed++;
}

async function call(db: SupabaseClient, name: string, args: Record<string, unknown>) {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data;
}

async function denied(label: string, db: SupabaseClient, name: string, args: Record<string, unknown>, expected: RegExp) {
  const { error } = await db.rpc(name, args);
  check(label, Boolean(error && expected.test(error.message)), error?.message ?? "was allowed");
}

async function run() {
  const [admin, student, other, a, b, unverified] = await Promise.all(
    (["admin", "student", "other", "scribe1", "scribe2", "scribe3"] as const).map(signIn),
  );

  // Far in the future, so real demo exams never clash with the test.
  const base = Date.now() + 400 * 86_400_000;
  const at = (hours: number) => new Date(base + hours * 3_600_000).toISOString();
  const post = async (name: string, from: number) => {
    const id = (await call(student.db, "save_request", {
      p_id: null, p_exam_name: `[test] ${name}`, p_subject: "Economics", p_language: "English",
      p_city: "Lahore", p_venue: "Main Hall", p_starts_at: at(from), p_ends_at: at(from + 2),
      p_support_needed: "Write my spoken answers", p_scribe_rules: "",
    })) as string;
    created.push(id);
    return id;
  };
  const get = async (id: string) =>
    (await service.from("exam_requests").select("status, updated_at").eq("id", id).single()).data!;
  const approve = async (id: string) =>
    call(admin.db, "review_request", { p_request: id, p_approve: true, p_reason: null, p_seen_updated_at: (await get(id)).updated_at });
  const accept = (id: string, kind: string) => ({ p_request: id, p_kind: kind, p_meets_rules: true });
  const notified = async (user: { db: SupabaseClient }, id: string, text: string) => {
    const { data } = await user.db.from("notifications").select("message").eq("request_id", id);
    return (data ?? []).some((n) => n.message.includes(text));
  };

  const exam = await post("Main path", 0);
  check("request is saved as waiting for review", (await get(exam)).status === "pending_review");
  check("admin is notified", await notified(admin, exam, "waiting for review"));
  await denied("student cannot approve", student.db, "review_request",
    { p_request: exam, p_approve: true, p_reason: null, p_seen_updated_at: (await get(exam)).updated_at }, /permission/);
  const hidden = await other.db.from("exam_requests").select("id").eq("id", exam);
  check("another student cannot read it", hidden.data?.length === 0, hidden);
  const promote = await student.db.from("profiles").update({ role: "admin" }).eq("id", student.id);
  check("a user cannot change their own role", Boolean(promote.error));

  await approve(exam);
  check("matching scribe is notified", await notified(a, exam, "matches you"));
  check("unverified scribe is not notified", !(await notified(unverified, exam, "")));
  await denied("unverified scribe cannot accept", unverified.db, "accept_request", accept(exam, "primary"), /verify you/);

  const race = await Promise.all([a, b].map((s) => s.db.rpc("accept_request", accept(exam, "primary"))));
  check("two scribes at once: exactly one gets the place", race.filter((r) => !r.error).length === 1, race.map((r) => r.error?.message));
  const [main, second] = race[0].error ? [b, a] : [a, b];
  await call(second.db, "accept_request", accept(exam, "backup"));
  check("student is notified", await notified(student, exam, "a scribe accepted"));
  const contact = await student.db.from("profiles").select("phone").eq("id", main.id).maybeSingle();
  check("student sees the scribe's phone", Boolean(contact.data?.phone));

  const clash = await post("Clash", 1);
  await approve(clash);
  await denied("overlapping exam is refused", main.db, "accept_request", accept(clash, "primary"), /clashes/);

  await call(main.db, "withdraw_assignment", { p_request: exam });
  const { data: promoted } = await service.from("assignments").select("scribe_id")
    .eq("request_id", exam).eq("kind", "primary").eq("status", "active").single();
  check("backup is promoted", promoted?.scribe_id === second.id);
  check("student is told", await notified(student, exam, "taken over"));

  await denied("cannot confirm before the exam ends", student.db, "confirm_completion", { p_request: exam }, /has ended/);
  const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
  await service.from("exam_requests").update({ starts_at: hoursAgo(3), ends_at: hoursAgo(1) }).eq("id", exam);
  await call(student.db, "confirm_completion", { p_request: exam });
  await call(second.db, "confirm_completion", { p_request: exam });
  check("both confirmations complete the exam", (await get(exam)).status === "completed");

  const reopen = await post("Reopen", 48);
  await approve(reopen);
  await call(a.db, "accept_request", accept(reopen, "primary"));
  await call(a.db, "withdraw_assignment", { p_request: reopen });
  check("without a backup the exam reopens", (await get(reopen)).status === "open");
  check("other scribes get an urgent alert", await notified(b, reopen, "urgently"));
}

async function main() {
  try {
    await run();
  } finally {
    if (created.length) {
      const { error } = await service.from("exam_requests").delete().in("id", created);
      if (error) console.error("Could not remove the test exams:", error.message);
    }
  }
  console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
  process.exit(failed ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
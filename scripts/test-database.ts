// Runs the real migrations in an in-memory Postgres and checks the rules.
// No Supabase project needed: npm run test:db
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
let failed = 0;

function check(name: string, ok: boolean, detail: unknown = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`);
  if (!ok) failed++;
}

type Row = Record<string, unknown>;

/** Runs SQL as a signed-in user, with row level security applied. */
async function as(user: string, sql: string, params: unknown[] = []): Promise<Row[]> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.uid', $1, true)", [user]);
    await tx.exec("set local role authenticated");
    return (await tx.query<Row>(sql, params)).rows;
  });
}

async function denied(name: string, user: string, sql: string, params: unknown[], expected: RegExp) {
  try {
    await as(user, sql, params);
    check(name, false, "was allowed");
  } catch (error) {
    const message = (error as Error).message;
    check(name, expected.test(message), message);
  }
}

async function main() {
  // Minimal stand-in for what Supabase provides.
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; grant usage on schema auth to authenticated;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
  `);
  for (const file of ["001_schema.sql", "002_policies.sql", "003_functions.sql"]) {
    await db.exec(readFileSync(join(process.cwd(), "supabase/migrations", file), "utf8"));
  }

  const id = (n: number) => `00000000-0000-0000-0000-00000000000${n}`;
  const [student, scribeA, scribeB, scribeC, admin, stranger] = [1, 2, 3, 4, 5, 6].map(id);
  const addUser = (uid: string, name: string, role: string) =>
    db.query("insert into auth.users values ($1, $2, $3)", [uid, `${name}@example.test`, { full_name: name, role }]);
  await addUser(student, "Student One", "student");
  await addUser(scribeA, "Scribe A", "scribe");
  await addUser(scribeB, "Scribe B", "scribe");
  await addUser(scribeC, "Scribe C", "scribe");
  await addUser(admin, "Admin", "admin");
  await addUser(stranger, "Student Two", "student");

  const role = await db.query<Row>("select role from public.profiles where id = $1", [admin]);
  check("sign-up cannot create an admin", role.rows[0].role === "student", role.rows);
  await db.query("update public.profiles set role = 'admin' where id = $1", [admin]);

  const saveScribe = "select public.save_scribe_profile($1, '5550100', $2, $3, $4, 'Graduate')";
  for (const [uid, name] of [[scribeA, "Scribe A"], [scribeB, "Scribe B"], [scribeC, "Scribe C"]]) {
    await as(uid, saveScribe, [name, "Testville", ["Mathematics"], ["English"]]);
  }

  const save = "select public.save_request($1,$2,'Mathematics','English',$3,'Main Hall',$4,$5,'Write my answers','') as id";
  const at = (hours: number) => new Date(Date.now() + hours * 3600_000).toISOString();
  const post = async (name: string, from = 48, to = 50, city = "testville ") =>
    (await as(student, save, [null, name, city, at(from), at(to)]))[0].id as string;
  const statusOf = async (r: string) =>
    (await db.query<Row>("select status, updated_at::text as seen from public.exam_requests where id = $1", [r])).rows[0];
  const review = "select public.review_request($1, $2, $3, $4)";
  const approve = async (r: string) => as(admin, review, [r, true, null, (await statusOf(r)).seen]);
  const accept = "select public.accept_request($1, $2, $3)";
  const messages = async (uid: string, r: string) =>
    (await as(uid, "select message from public.notifications where request_id = $1", [r])).map((m) => String(m.message));

  // Permissions
  const exam = await post("Algebra final");
  await denied("student cannot approve", student, review, [exam, true, null, (await statusOf(exam)).seen], /permission/);
  await denied("user cannot change own role", student, "update public.profiles set role = 'admin' where id = $1", [student], /permission denied/);
  await denied("user cannot edit status directly", student, "update public.exam_requests set status = 'open'", [], /permission denied/);
  await denied("user cannot forge notifications", student, "insert into public.notifications (user_id, message) values ($1, 'x')", [admin], /permission denied/);
  check("another student cannot read the request",
    (await as(stranger, "select id from public.exam_requests")).length === 0);
  await denied("past exams are refused", student, save, [null, "Old exam", "Testville", at(-5), at(-3)], /future/);

  // Stale review and editing
  const seen = (await statusOf(exam)).seen;
  await as(student, save, [exam, "Algebra final", "Testville", at(48), at(50)]);
  await denied("admin cannot approve a changed request", admin, review, [exam, true, null, seen], /just changed/);

  // Matching
  await as(admin, "select public.verify_scribe($1, true)", [scribeA]);
  await as(admin, "select public.verify_scribe($1, true)", [scribeB]);
  await approve(exam);
  check("approved request is open", (await statusOf(exam)).status === "open");
  check("matching scribe is notified", (await messages(scribeA, exam)).some((m) => m.includes("matches you")));
  check("unverified scribe is not notified", (await messages(scribeC, exam)).length === 0);
  check("unverified scribe cannot see the request", (await as(scribeC, "select id from public.exam_requests")).length === 0);
  check("scribe cannot see student contact before accepting",
    (await as(scribeA, "select id from public.profiles where id = $1", [student])).length === 0);
  await denied("unverified scribe cannot accept", scribeC, accept, [exam, "primary", true], /verify you/);
  await denied("scribe must confirm the rules", scribeA, accept, [exam, "primary", false], /exam rules/);
  await denied("edits are locked after approval", student, save, [exam, "Changed", "Testville", at(48), at(50)], /no longer be edited/);

  // Accept, backup and overlap
  await as(scribeA, accept, [exam, "primary", true]);
  check("accepted request is assigned", (await statusOf(exam)).status === "assigned");
  check("student can now see the scribe's contact",
    (await as(student, "select phone from public.profiles where id = $1", [scribeA]))[0]?.phone === "5550100");
  await denied("second main scribe is refused", scribeB, accept, [exam, "primary", true], /just took/);
  await as(scribeB, accept, [exam, "backup", true]);
  const clash = await post("Clashing exam", 49, 51);
  await approve(clash);
  await denied("overlapping exams are refused", scribeA, accept, [clash, "primary", true], /clashes/);

  // Withdrawal
  await as(scribeA, "select public.withdraw_assignment($1)", [exam]);
  const primary = await db.query<Row>(
    "select scribe_id from public.assignments where request_id = $1 and kind = 'primary' and status = 'active'", [exam]);
  check("backup is promoted", primary.rows[0]?.scribe_id === scribeB, primary.rows);
  check("student is told about the backup", (await messages(student, exam)).some((m) => m.includes("taken over")));
  check("withdrawn scribe loses access", (await as(scribeA, "select id from public.exam_requests where id = $1", [exam])).length === 0);
  await as(admin, "select public.verify_scribe($1, true)", [scribeC]);
  await as(scribeB, "select public.withdraw_assignment($1)", [exam]);
  check("request reopens without a backup", (await statusOf(exam)).status === "open");
  check("other scribes get an urgent alert", (await messages(scribeC, exam)).some((m) => m.includes("urgently")));

  // Completion
  await as(scribeC, accept, [exam, "primary", true]);
  const confirm = "select public.confirm_completion($1)";
  await denied("cannot confirm before the exam ends", student, confirm, [exam], /has ended/);
  await db.query("update public.exam_requests set starts_at = now() - interval '3 hours', ends_at = now() - interval '1 hour' where id = $1", [exam]);
  await denied("cannot withdraw after the exam starts", scribeC, "select public.withdraw_assignment($1)", [exam], /has started/);
  await denied("a stranger cannot confirm", stranger, confirm, [exam], /permission/);
  await as(student, confirm, [exam]);
  check("one confirmation is not enough", (await statusOf(exam)).status === "assigned");
  await as(scribeC, confirm, [exam]);
  check("both confirmations complete it", (await statusOf(exam)).status === "completed");
  check("contact details close afterwards",
    (await as(student, "select id from public.profiles where id = $1", [scribeC])).length === 0);

  // Rejection, cancellation and removing a scribe
  const second = await post("Physics paper", 100, 102);
  await denied("rejection needs a reason", admin, review, [second, false, "", (await statusOf(second)).seen], /reason/);
  await as(admin, review, [second, false, "Please add the venue room", (await statusOf(second)).seen]);
  await as(student, save, [second, "Physics paper", "Testville", at(100), at(102)]);
  check("rejected request can be resubmitted", (await statusOf(second)).status === "pending_review");
  await approve(second);
  await as(scribeA, accept, [second, "primary", true]);
  await as(admin, "select public.verify_scribe($1, false)", [scribeA]);
  check("removing a scribe reopens their exam", (await statusOf(second)).status === "open");
  await as(scribeB, accept, [second, "primary", true]);
  await as(student, "select public.cancel_request($1)", [second]);
  check("cancelling notifies the scribe", (await messages(scribeB, second)).some((m) => m.includes("cancelled")));
  check("student sees the full timeline",
    (await as(student, "select id from public.request_events where request_id = $1", [second])).length >= 6);

  console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
  process.exit(failed ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

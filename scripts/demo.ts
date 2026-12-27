// Adds demo exams by running the real workflow with the test accounts: npm run demo
import type { SupabaseClient } from "@supabase/supabase-js";
import { service, signIn } from "./supabase";

async function call(db: SupabaseClient, name: string, args: Record<string, unknown>) {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data;
}

async function main() {
  const [admin, student, main, backup] = await Promise.all(
    (["admin", "student", "scribe1", "scribe2"] as const).map(signIn),
  );
  const existing = await student.db.from("exam_requests").select("id").limit(1);
  if (existing.data?.length) return console.log("Demo exams already exist.");

  const post = async (name: string, subject: string, language: string, days: number) => {
    const start = new Date(Date.now() + days * 86_400_000);
    start.setHours(9, 0, 0, 0);
    return (await call(student.db, "save_request", {
      p_id: null, p_exam_name: name, p_subject: subject, p_language: language, p_city: "Lahore",
      p_venue: "Main Hall, Room 12", p_starts_at: start.toISOString(),
      p_ends_at: new Date(start.getTime() + 3 * 3_600_000).toISOString(),
      p_support_needed: "Read each question aloud and write my spoken answers.",
      p_scribe_rules: "The scribe must not teach this subject.",
    })) as string;
  };
  const approve = async (id: string) => {
    const { data } = await admin.db.from("exam_requests").select("updated_at").eq("id", id).single();
    await call(admin.db, "review_request", { p_request: id, p_approve: true, p_reason: null, p_seen_updated_at: data!.updated_at });
  };
  const accept = (db: SupabaseClient, id: string, kind: string) =>
    call(db, "accept_request", { p_request: id, p_kind: kind, p_meets_rules: true });

  const done = await post("English midterm", "English", "English", 3);
  await approve(done);
  await accept(main.db, done, "primary");
  const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
  await service.from("exam_requests").update({ starts_at: ago(28), ends_at: ago(25) }).eq("id", done);
  await call(student.db, "confirm_completion", { p_request: done });
  await call(main.db, "confirm_completion", { p_request: done });

  const assigned = await post("Economics paper 2", "Economics", "English", 9);
  await approve(assigned);
  await accept(main.db, assigned, "primary");
  await accept(backup.db, assigned, "backup");

  await approve(await post("Mathematics final", "Mathematics", "Urdu", 5));
  await post("English literature essay", "English", "English", 14);
  console.log("Added 4 demo exams.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
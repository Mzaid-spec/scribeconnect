import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Band } from "@/components/band";
import { Empty, ExamCard, ExamList } from "@/components/exam";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isPast } from "@/lib/time";
import type { Assignment, ExamRequest, ScribeProfile } from "@/lib/types";

export const metadata: Metadata = { title: "Exams" };

export default async function ScribePage() {
  const profile = await requireProfile("scribe");
  const supabase = await createClient();
  const [scribeResult, examResult, assignmentResult] = await Promise.all([
    supabase.from("scribe_profiles").select("*").eq("user_id", profile.id).maybeSingle(),
    supabase.from("exam_requests").select("*").order("starts_at"),
    supabase.from("assignments").select("request_id, scribe_id, kind, status").neq("status", "withdrawn"),
  ]);
  const error = scribeResult.error ?? examResult.error ?? assignmentResult.error;
  if (error) throw new Error(error.message);
  const scribe = scribeResult.data as ScribeProfile | null;
  if (!scribe) redirect("/scribe/profile");

  // The database only returns exams this scribe has joined or could join.
  const exams = examResult.data as ExamRequest[];
  const mine = new Map((assignmentResult.data as Assignment[]).map((a) => [a.request_id, a]));
  const matches = exams.filter((e) => !mine.has(e.id));
  const active = exams.filter((e) => mine.get(e.id)?.status === "active");
  const past = exams.filter((e) => mine.has(e.id) && mine.get(e.id)?.status !== "active").reverse();

  return (
    <div className="space-y-10">
      <Band title="Exams" stats={[
        { label: "Upcoming", value: active.length },
        { label: "Match you now", value: matches.length },
        { label: "Past", value: past.length },
      ]} />

      {scribe.verification_status !== "verified" && (
        <div className="panel max-w-2xl space-y-2">
          <h2>{scribe.verification_status === "pending" ? "Your profile is being checked" : "Your profile was not verified"}</h2>
          <p>
            {scribe.verification_status === "pending"
              ? "An admin will verify you soon. Matching exams appear here after that."
              : "Update your details to ask for another check."}
          </p>
          <Link href="/scribe/profile" className="link">Review my profile</Link>
        </div>
      )}

      <section className="space-y-4">
        <h2>My upcoming exams</h2>
        {active.length ? (
          <ExamList>
            {active.map((exam) => {
              const isMain = mine.get(exam.id)?.kind === "primary";
              const due = isMain && isPast(exam.ends_at) && !exam.scribe_confirmed_at;
              return (
                <ExamCard
                  key={exam.id} exam={exam}
                  note={due ? "Did this exam take place? Open it to confirm."
                    : isMain ? "You are the main scribe." : "You are the backup scribe."}
                />
              );
            })}
          </ExamList>
        ) : <Empty><p>Exams you accept will appear here.</p></Empty>}
      </section>

      {scribe.verification_status === "verified" && (
        <section className="space-y-4">
          <h2>Exams that match you</h2>
          {matches.length ? (
            <ExamList>
              {matches.map((exam) => (
                <ExamCard key={exam.id} exam={exam}
                  note={exam.status === "open" ? "Needs a main scribe" : "Needs a backup scribe"} />
              ))}
            </ExamList>
          ) : (
            <Empty>
              <p>
                No exams match right now. We will notify you when one does.{" "}
                <Link href="/scribe/profile" className="link">Add more subjects or languages</Link> to match more students.
              </p>
            </Empty>
          )}
        </section>
      )}

      {past.length > 0 && (
        <section className="space-y-4">
          <h2>Past</h2>
          <ExamList>{past.map((exam) => <ExamCard key={exam.id} exam={exam} />)}</ExamList>
        </section>
      )}
    </div>
  );
}
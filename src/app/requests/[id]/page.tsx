import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  acceptRequest, cancelRequest, confirmCompletion, reviewRequest, withdraw,
} from "@/app/actions";
import { Band } from "@/components/band";
import { Slots, StatusBadge, Stepper } from "@/components/exam";
import { ActionForm, Confirmation, Field, SubmitButton } from "@/components/form";
import { LocalTime } from "@/components/local-time";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isPast } from "@/lib/time";
import type { Assignment, ExamRequest, Profile, ScribeProfile } from "@/lib/types";

export const metadata: Metadata = { title: "Exam details" };

type TimelineEvent = { id: number; event: string; created_at: string };

function Contact({ title, person, extra }: { title: string; person?: Profile; extra?: string }) {
  if (!person) return null;
  return (
    <div>
      <h3>{title}</h3>
      <p>{person.full_name}{extra && `, ${extra}`}</p>
      {person.phone
        ? <a className="link" href={`tel:${person.phone}`}>{person.phone}</a>
        : <p className="text-muted">No phone number added yet</p>}
    </div>
  );
}

export default async function RequestPage({ params }: PageProps<"/requests/[id]">) {
  const profile = await requireProfile();
  const { id } = await params;
  const supabase = await createClient();
  // Row level security decides whether this user may see the exam at all.
  const { data } = await supabase.from("exam_requests").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const exam = data as ExamRequest;

  const [assignmentResult, eventResult] = await Promise.all([
    supabase.from("assignments").select("request_id, scribe_id, kind, status").eq("request_id", id),
    supabase.from("request_events").select("id, event, created_at").eq("request_id", id).order("id"),
  ]);
  const error = assignmentResult.error ?? eventResult.error;
  if (error) throw new Error(error.message);
  const assignments = (assignmentResult.data as Assignment[]).filter((a) => ["active", "completed"].includes(a.status));
  const events = eventResult.data as TimelineEvent[];

  const people = [exam.student_id, ...assignments.map((a) => a.scribe_id)];
  const [profileResult, scribeResult] = await Promise.all([
    supabase.from("profiles").select("id, role, full_name, phone, city").in("id", people),
    supabase.from("scribe_profiles").select("user_id, education_level").in("user_id", people),
  ]);
  const profiles = new Map(((profileResult.data ?? []) as Profile[]).map((p) => [p.id, p]));
  const education = new Map(
    ((scribeResult.data ?? []) as Pick<ScribeProfile, "user_id" | "education_level">[]).map((s) => [s.user_id, s.education_level]),
  );

  const main = assignments.find((a) => a.kind === "primary");
  const backup = assignments.find((a) => a.kind === "backup");
  const mine = assignments.find((a) => a.scribe_id === profile.id && a.status === "active");
  const started = isPast(exam.starts_at);
  const ended = isPast(exam.ends_at);
  const isStudent = profile.id === exam.student_id;
  const isAdmin = profile.role === "admin";
  const slotName = (a?: Assignment) => a && (profiles.get(a.scribe_id)?.full_name ?? "Confirmed");
  const hidden = <input type="hidden" name="id" value={exam.id} />;

  const canConfirm = exam.status === "assigned" && ended && (isStudent || mine?.kind === "primary");
  const alreadyConfirmed = isStudent ? exam.student_confirmed_at : exam.scribe_confirmed_at;
  const canAccept = profile.role === "scribe" && !assignments.some((a) => a.scribe_id === profile.id)
    && ["open", "assigned"].includes(exam.status) && !started;

  return (
    <div className="space-y-8">
      <Band title={exam.exam_name} intro={<LocalTime from={exam.starts_at} to={exam.ends_at} />}
        action={<Link href={`/${profile.role}`} className="btn btn-ghost">Back to dashboard</Link>}>
        <Stepper status={exam.status} />
      </Band>
      <StatusBadge status={exam.status} />

      <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <div className="space-y-6">
          {exam.status === "rejected" && (
            <section className="panel note-bad space-y-3">
              <h2>Changes needed</h2>
              <p>{exam.rejection_reason}</p>
              {isStudent && <Link href={`/student/${exam.id}/edit`} className="btn btn-main">Edit and resubmit</Link>}
            </section>
          )}

          <section className="panel space-y-5">
            <h2>Exam details</h2>
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><dt className="text-muted">When</dt><dd className="text-lg font-bold"><LocalTime from={exam.starts_at} to={exam.ends_at} /></dd></div>
              <div><dt className="text-muted">Subject</dt><dd className="font-bold">{exam.subject}</dd></div>
              <div><dt className="text-muted">Answers written in</dt><dd className="font-bold">{exam.language}</dd></div>
              <div><dt className="text-muted">City</dt><dd className="font-bold">{exam.city}</dd></div>
              <div><dt className="text-muted">Venue</dt><dd className="font-bold">{exam.venue}</dd></div>
              <div className="sm:col-span-2"><dt className="text-muted">What the scribe will do</dt><dd className="whitespace-pre-line">{exam.support_needed}</dd></div>
              <div className="sm:col-span-2"><dt className="text-muted">Exam board rules for scribes</dt><dd className="whitespace-pre-line">{exam.scribe_rules || "None given"}</dd></div>
            </dl>
          </section>

          {events.length > 0 && (
            <section className="panel space-y-4">
              <h2>Progress</h2>
              <ol className="space-y-4 border-l-2 border-line pl-4">
                {events.map((event) => (
                  <li key={event.id}>
                    <p className="font-bold">{event.event}</p>
                    <p className="text-muted"><LocalTime from={event.created_at} /></p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>

        <div className="space-y-6">
          {(isStudent || isAdmin) && ["open", "assigned", "completed"].includes(exam.status) && (
            <section className="panel space-y-4">
              <h2>Scribes</h2>
              <Slots main={slotName(main)} backup={slotName(backup)} />
              {main && <Contact title="Main scribe" person={profiles.get(main.scribe_id)} extra={education.get(main.scribe_id)} />}
              {backup && <Contact title="Backup scribe" person={profiles.get(backup.scribe_id)} extra={education.get(backup.scribe_id)} />}
            </section>
          )}

          {(mine || isAdmin) && (
            <section className="panel space-y-4">
              {mine && <p className="note font-bold">You are the {mine.kind === "primary" ? "main" : "backup"} scribe.</p>}
              <Contact title="Student" person={profiles.get(exam.student_id)} />
            </section>
          )}

          {isAdmin && exam.status === "pending_review" && (
            <section className="panel space-y-4">
              <h2>Review this request</h2>
              <ActionForm action={reviewRequest}>
                {hidden}
                <input type="hidden" name="updated_at" value={exam.updated_at} />
                <Field label="Reason, if changes are needed" name="reason" multiline optional hint="The student sees this message." />
                <div className="flex flex-wrap gap-3">
                  <SubmitButton name="decision" value="approve">Approve</SubmitButton>
                  <SubmitButton look="bad" name="decision" value="reject">Ask for changes</SubmitButton>
                </div>
              </ActionForm>
            </section>
          )}

          {canAccept && (
            <section className="panel space-y-4">
              <h2>{exam.status === "open" ? "Be the main scribe" : "Be the backup scribe"}</h2>
              <p>
                {exam.status === "open"
                  ? "The student will rely on you being there. You will see their contact details after accepting."
                  : "Keep this time free. You become the main scribe if the current one withdraws."}
              </p>
              <ActionForm action={acceptRequest}>
                {hidden}
                <input type="hidden" name="kind" value={exam.status === "open" ? "primary" : "backup"} />
                <Confirmation name="meets_rules">I have read the exam details, I meet the rules for scribes, and I am free at this time.</Confirmation>
                <SubmitButton>Accept this exam</SubmitButton>
              </ActionForm>
            </section>
          )}

          {canConfirm && (
            <section className="panel space-y-4">
              <h2>Did the exam take place?</h2>
              {alreadyConfirmed ? (
                <p>You confirmed it. We are waiting for {isStudent ? "your scribe" : "the student"} to confirm too.</p>
              ) : (
                <ActionForm action={confirmCompletion}>
                  {hidden}
                  <SubmitButton>Yes, it took place</SubmitButton>
                </ActionForm>
              )}
            </section>
          )}

          {isStudent && exam.status === "pending_review" && (
            <Link href={`/student/${exam.id}/edit`} className="btn btn-quiet">Edit request</Link>
          )}

          {isStudent && !["completed", "cancelled"].includes(exam.status) && (
            <details className="panel space-y-3">
              <summary className="font-bold text-bad">Cancel this request</summary>
              <p>This cannot be undone. Any scribes who accepted will be told they are no longer needed.</p>
              <ActionForm action={cancelRequest}>{hidden}<SubmitButton look="bad">Cancel request</SubmitButton></ActionForm>
            </details>
          )}

          {mine && !started && (
            <details className="panel space-y-3">
              <summary className="font-bold text-bad">Withdraw from this exam</summary>
              <p>You cannot rejoin this exam afterwards. The student is told straight away.</p>
              <ActionForm action={withdraw}>{hidden}<SubmitButton look="bad">Withdraw</SubmitButton></ActionForm>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}
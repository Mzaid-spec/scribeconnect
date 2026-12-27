import type { Metadata } from "next";
import Link from "next/link";
import { saveContact } from "@/app/actions";
import { Band } from "@/components/band";
import { Empty, ExamCard, ExamList, Slots } from "@/components/exam";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { Icon } from "@/components/icon";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isPast } from "@/lib/time";
import type { ExamRequest } from "@/lib/types";

export const metadata: Metadata = { title: "My exams" };

function noteFor(exam: ExamRequest) {
  if (exam.status === "rejected") return "Changes are needed before this can be approved.";
  if (exam.status === "assigned" && isPast(exam.ends_at) && !exam.student_confirmed_at) {
    return "Did this exam take place? Open it to confirm.";
  }
  if (["open", "pending_review"].includes(exam.status) && isPast(exam.starts_at)) {
    return "The exam date has passed without a scribe.";
  }
}

export default async function StudentPage() {
  const profile = await requireProfile("student");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("exam_requests")
    .select("*, assignments(request_id, scribe_id, kind, status)")
    .order("starts_at");
  if (error) throw new Error(error.message);
  const exams = data as ExamRequest[];
  const current = exams.filter((e) => !["completed", "cancelled"].includes(e.status));
  const past = exams.filter((e) => ["completed", "cancelled"].includes(e.status)).reverse();

  return (
    <div className="space-y-10">
      <Band
        title="My exams"
        action={<Link href="/student/new" className="btn btn-mark"><Icon name="plus" className="size-5" />Request a scribe</Link>}
        stats={[
          { label: "Current exams", value: current.length },
          { label: "Scribe confirmed", value: current.filter((e) => e.status === "assigned").length },
          { label: "Need your action", value: current.filter(noteFor).length },
        ]}
      />

      {!profile.phone && (
        <section className="panel max-w-2xl space-y-4">
          <div>
            <h2>Add your phone number</h2>
            <p className="text-muted">Only scribes who accept your exam can see it, and only until the exam is complete.</p>
          </div>
          <ActionForm action={saveContact}>
            <Field label="Full name" name="full_name" autoComplete="name" defaultValue={profile.full_name} />
            <Field label="Phone number" name="phone" type="tel" autoComplete="tel" />
            <SubmitButton>Save contact details</SubmitButton>
          </ActionForm>
        </section>
      )}

      <section className="space-y-4">
        <h2>Current</h2>
        {current.length ? (
          <ExamList>
            {current.map((exam) => {
              const active = exam.assignments?.filter((a) => a.status === "active") ?? [];
              return (
                <ExamCard key={exam.id} exam={exam} note={noteFor(exam)}>
                  {["open", "assigned"].includes(exam.status) && (
                    <Slots
                      main={active.some((a) => a.kind === "primary") ? "Confirmed" : null}
                      backup={active.some((a) => a.kind === "backup") ? "Standing by" : null}
                    />
                  )}
                </ExamCard>
              );
            })}
          </ExamList>
        ) : (
          <Empty>
            <p>You have no exams here yet. Post one as early as you can, so scribes have time to plan.</p>
          </Empty>
        )}
      </section>

      {past.length > 0 && (
        <section className="space-y-4">
          <h2>Past</h2>
          <ExamList>{past.map((exam) => <ExamCard key={exam.id} exam={exam} />)}</ExamList>
        </section>
      )}
    </div>
  );
}
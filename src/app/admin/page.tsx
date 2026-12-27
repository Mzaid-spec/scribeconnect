import type { Metadata } from "next";
import Link from "next/link";
import { Band } from "@/components/band";
import { Empty, ExamCard, ExamList } from "@/components/exam";
import { requireProfile } from "@/lib/auth";
import { STATUS_LABELS } from "@/lib/constants";
import { createClient } from "@/lib/supabase/server";
import { isPast, isWithinDays } from "@/lib/time";
import type { ExamRequest, RequestStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Requests" };

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  await requireProfile("admin");
  const { status } = await searchParams;
  const supabase = await createClient();
  const [examResult, scribeResult] = await Promise.all([
    supabase.from("exam_requests").select("*").order("starts_at"),
    supabase.from("scribe_profiles").select("user_id", { count: "exact", head: true }).eq("verification_status", "pending"),
  ]);
  const error = examResult.error ?? scribeResult.error;
  if (error) throw new Error(error.message);

  const exams = examResult.data as ExamRequest[];
  const statuses = Object.keys(STATUS_LABELS) as RequestStatus[];
  const selected = statuses.find((s) => s === status) ?? "pending_review";
  const shown = exams.filter((e) => e.status === selected);
  const urgent = exams.filter((e) => e.status === "open" && isWithinDays(e.starts_at, 7));
  const pendingScribes = scribeResult.count ?? 0;

  return (
    <div className="space-y-10">
      <Band title="Requests" stats={[
        { label: "Waiting for review", value: exams.filter((e) => e.status === "pending_review").length },
        { label: "Urgent, no scribe", value: urgent.length },
        { label: "Scribes to verify", value: pendingScribes },
      ]} />

      {pendingScribes > 0 && (
        <p className="note w-fit">
          <Link href="/admin/scribes" className="link">
            {pendingScribes} {pendingScribes === 1 ? "scribe is" : "scribes are"} waiting for verification
          </Link>
        </p>
      )}

      {urgent.length > 0 && (
        <section className="space-y-4">
          <h2>Within 7 days and still no scribe</h2>
          <ExamList>{urgent.map((exam) => <ExamCard key={exam.id} exam={exam} />)}</ExamList>
        </section>
      )}

      <section className="space-y-5">
        <h2>All requests by status</h2>
        <nav aria-label="Request status" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {statuses.map((s) => (
            <Link
              key={s} href={`/admin?status=${s}`} aria-current={s === selected ? "page" : undefined}
              className={`rounded-2xl border-2 p-3 leading-tight hover:border-pen ${s === selected ? "border-cobalt bg-cobalt text-white" : "border-line bg-paper"}`}
            >
              <span className="block text-2xl font-bold tabular-nums">{exams.filter((e) => e.status === s).length}</span>
              {STATUS_LABELS[s]}
            </Link>
          ))}
        </nav>
        <h3>{STATUS_LABELS[selected]}</h3>
        {shown.length ? (
          <ExamList>
            {shown.map((exam) => (
              <ExamCard key={exam.id} exam={exam}
                note={["open", "pending_review"].includes(exam.status) && isPast(exam.starts_at) ? "The exam date has passed." : undefined} />
            ))}
          </ExamList>
        ) : <Empty><p>No requests with this status.</p></Empty>}
      </section>
    </div>
  );
}
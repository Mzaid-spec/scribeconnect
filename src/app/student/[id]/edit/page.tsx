import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Band } from "@/components/band";
import { RequestForm } from "@/components/request-form";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ExamRequest } from "@/lib/types";

export const metadata: Metadata = { title: "Edit request" };

export default async function EditRequestPage({ params }: PageProps<"/student/[id]/edit">) {
  await requireProfile("student");
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("exam_requests").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const exam = data as ExamRequest;
  if (!["pending_review", "rejected"].includes(exam.status)) redirect(`/requests/${id}`);
  return (
    <div className="space-y-5">
      <Band title="Edit request" intro={exam.exam_name} />
      {exam.rejection_reason && (
        <p className="note note-bad max-w-2xl"><strong>What to change:</strong> {exam.rejection_reason}</p>
      )}
      <RequestForm exam={exam} />
    </div>
  );
}
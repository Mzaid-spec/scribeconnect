import Link from "next/link";
import { STATUS_LABELS } from "@/lib/constants";
import type { ExamRequest, RequestStatus } from "@/lib/types";
import { Icon, type IconName } from "./icon";
import { DateTile, LocalTime } from "./local-time";

const LOOK: Record<RequestStatus, [IconName, string]> = {
  pending_review: ["clock", "bg-pen/12 text-pen"],
  open: ["search", "bg-mark text-on-mark"],
  assigned: ["check", "bg-good/15 text-good"],
  completed: ["check", "bg-good text-paper"],
  rejected: ["edit", "bg-bad/12 text-bad"],
  cancelled: ["close", "bg-control/20 text-ink"],
};

export function StatusBadge({ status }: { status: RequestStatus }) {
  const [icon, look] = LOOK[status];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 font-bold ${look}`}>
      <Icon name={icon} className="size-4" />{STATUS_LABELS[status]}
    </span>
  );
}

/** The two places every exam needs filled: a main scribe and a backup. */
export function Slots({ main, backup }: { main?: string | null; backup?: string | null }) {
  return (
    <dl className="grid grid-cols-2 gap-2">
      {([["Main scribe", main], ["Backup scribe", backup]] as const).map(([label, value]) => (
        <div key={label}
          className={`rounded-xl border-2 px-3 py-2 ${value ? "border-good bg-good/8" : "border-dashed border-control"}`}>
          <dt className="leading-tight text-muted">{label}</dt>
          <dd className={`flex items-center gap-1.5 font-bold ${value ? "text-good" : ""}`}>
            {value && <Icon name="check" className="size-4" />}{value ?? "Not filled yet"}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const STEPS: [RequestStatus, string][] = [
  ["pending_review", "Reviewed"], ["open", "Scribe found"], ["assigned", "Exam done"],
];

/** How far an exam has got. Each step is done once the exam moves past its status. */
export function Stepper({ status }: { status: RequestStatus }) {
  const done = status === "completed" ? STEPS.length : STEPS.findIndex(([s]) => s === status);
  if (done < 0) return null;
  return (
    <ol className="grid max-w-xl grid-cols-4 gap-2">
      {["Posted", ...STEPS.map(([, label]) => label)].map((label, i) => (
        <li key={label} className="space-y-1.5 leading-tight">
          <span className={`block h-2 rounded-full ${i <= done ? "bg-mark" : "bg-white/30"}`} />
          <span className={i <= done ? "font-bold" : "text-[#e3e7ff]"}>{label}</span>
          <span className="sr-only">{i <= done ? " (done)" : " (not yet)"}</span>
        </li>
      ))}
    </ol>
  );
}

export function ExamCard({
  exam, note, children,
}: { exam: ExamRequest; note?: string; children?: React.ReactNode }) {
  return (
    <li className="panel space-y-4 transition-colors focus-within:border-pen hover:border-pen">
      <div className="flex gap-4">
        <DateTile iso={exam.starts_at} />
        <div className="min-w-0 space-y-1.5">
          <h3 className="text-xl">
            <Link href={`/requests/${exam.id}`} className="underline decoration-pen decoration-2 underline-offset-4 hover:text-pen">{exam.exam_name}</Link>
          </h3>
          <StatusBadge status={exam.status} />
        </div>
      </div>
      <div className="space-y-1">
        <p className="flex gap-2"><Icon name="clock" className="mt-0.5 size-5 text-pen" /><LocalTime from={exam.starts_at} to={exam.ends_at} /></p>
        <p className="flex gap-2"><Icon name="pin" className="mt-0.5 size-5 text-pen" />{exam.city}</p>
        <p className="flex gap-2"><Icon name="edit" className="mt-0.5 size-5 text-pen" />{exam.subject}, written in {exam.language}</p>
      </div>
      {note && <p className="note font-bold">{note}</p>}
      {children}
    </li>
  );
}

export function ExamList({ children }: { children: React.ReactNode }) {
  return <ul className="grid items-start gap-4 md:grid-cols-2">{children}</ul>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="space-y-3 rounded-2xl border-2 border-dashed border-line p-6 text-muted">{children}</div>;
}
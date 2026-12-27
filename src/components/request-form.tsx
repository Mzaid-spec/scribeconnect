"use client";

import { saveRequest } from "@/app/actions";
import { LANGUAGES, SUBJECTS } from "@/lib/constants";
import type { ExamRequest } from "@/lib/types";
import { ActionForm, Field, SubmitButton } from "./form";
import { useInBrowser } from "./local-time";

const pad = (n: number) => String(n).padStart(2, "0");
const toDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Combines the date and time fields into an exact moment in the user's time zone. */
function prepare(form: FormData) {
  for (const name of ["starts_at", "ends_at"]) {
    const moment = new Date(`${form.get("date")}T${form.get(name)}`);
    form.set(name, Number.isNaN(moment.getTime()) ? "" : moment.toISOString());
  }
}

export function RequestForm({ exam, city }: { exam?: ExamRequest; city?: string }) {
  // Dates must be filled in using the browser's time zone, not the server's.
  if (!useInBrowser()) return <p>Loading the form…</p>;
  const start = exam && new Date(exam.starts_at);
  const end = exam && new Date(exam.ends_at);
  return (
    <ActionForm action={saveRequest} prepare={prepare} className="panel max-w-2xl space-y-5">
      {exam && <input type="hidden" name="id" value={exam.id} />}
      <Field label="Exam name" name="exam_name" hint="For example: Final year Economics paper 2" defaultValue={exam?.exam_name} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Subject" name="subject" options={SUBJECTS} defaultValue={exam?.subject} />
        <Field label="Language you will answer in" name="language" options={LANGUAGES} defaultValue={exam?.language} />
      </div>
      <Field label="Exam date" name="date" type="date" min={toDate(new Date())} defaultValue={start && toDate(start)} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Start time" name="starts_at" type="time" defaultValue={start && toTime(start)} />
        <Field label="End time, with any extra time" name="ends_at" type="time" defaultValue={end && toTime(end)} />
      </div>
      <Field label="City" name="city" hint="Only scribes in this city are matched, so check the spelling." defaultValue={exam?.city ?? city} />
      <Field label="Venue" name="venue" hint="Building, room and address" defaultValue={exam?.venue} />
      <Field
        label="What will the scribe do?" name="support_needed" multiline defaultValue={exam?.support_needed}
        hint="For example: read questions aloud and write my spoken answers. You do not need to share medical details."
      />
      <Field
        label="Exam board rules for scribes" name="scribe_rules" multiline optional defaultValue={exam?.scribe_rules}
        hint="For example: the scribe must not have studied this subject at degree level."
      />
      <SubmitButton>{exam ? "Save and send for review" : "Send for review"}</SubmitButton>
    </ActionForm>
  );
}
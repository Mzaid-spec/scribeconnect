import type { Metadata } from "next";
import { verifyScribe } from "@/app/actions";
import { Band } from "@/components/band";
import { Empty } from "@/components/exam";
import { ActionForm, SubmitButton } from "@/components/form";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Profile, ScribeProfile } from "@/lib/types";

export const metadata: Metadata = { title: "Scribes" };

type Scribe = ScribeProfile & { profiles: Profile };

const GROUPS = [
  ["pending", "Waiting for verification", "No one is waiting."],
  ["verified", "Verified", "No verified scribes yet."],
  ["rejected", "Not verified", "None."],
] as const;

export default async function ScribesPage() {
  await requireProfile("admin");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("scribe_profiles").select("*, profiles(id, full_name, phone, city)").order("updated_at");
  if (error) throw new Error(error.message);
  const scribes = data as unknown as Scribe[];

  return (
    <div className="space-y-10">
      <Band title="Scribes" intro="Call each volunteer and check their identity and education before verifying them." />
      {GROUPS.map(([status, title, empty]) => {
        const group = scribes.filter((s) => s.verification_status === status);
        return (
          <section key={status} className="space-y-4">
            <h2>{title} ({group.length})</h2>
            {group.length ? (
              <ul className="grid items-start gap-4 md:grid-cols-2">
                {group.map((scribe) => (
                  <li key={scribe.user_id} className="panel space-y-3">
                    <h3 className="text-xl">{scribe.profiles.full_name}</h3>
                    <p>
                      {scribe.education_level}, {scribe.profiles.city}<br />
                      <a className="link" href={`tel:${scribe.profiles.phone}`}>{scribe.profiles.phone}</a>
                    </p>
                    <p><strong>Subjects:</strong> {scribe.subjects.join(", ")}<br />
                      <strong>Languages:</strong> {scribe.languages.join(", ")}</p>
                    <ActionForm action={verifyScribe} className="space-y-3">
                      <input type="hidden" name="id" value={scribe.user_id} />
                      <div className="flex flex-wrap gap-3">
                        {status !== "verified" && (
                          <SubmitButton name="decision" value="verify">Verify<span className="sr-only"> {scribe.profiles.full_name}</span></SubmitButton>
                        )}
                        {status === "pending" && (
                          <SubmitButton look="bad" name="decision" value="reject">Do not verify<span className="sr-only"> {scribe.profiles.full_name}</span></SubmitButton>
                        )}
                      </div>
                      {status === "verified" && (
                        <details className="space-y-3">
                          <summary className="py-2 font-bold text-bad">Remove verification</summary>
                          <p>They will be taken off all upcoming exams. Backups step in, or the exam reopens.</p>
                          <SubmitButton look="bad" name="decision" value="reject">Remove {scribe.profiles.full_name}</SubmitButton>
                        </details>
                      )}
                    </ActionForm>
                  </li>
                ))}
              </ul>
            ) : <Empty><p>{empty}</p></Empty>}
          </section>
        );
      })}
    </div>
  );
}